/**
 * Konsultasi dokter hewan dan chat-nya.
 *
 * Satu percakapan hanya boleh dibuka oleh dua pihak: pemilik hewan
 * yang membuatnya, dan dokter yang dituju. Arah pesan (dari user atau
 * dari dokter) ditentukan server dari siapa yang login, bukan dari
 * body request -- kalau tidak, user bisa membuat pesan yang seolah
 * datang dari dokter.
 */
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { badRequest, forbidden, notFound } from '../http/errors.js';
import { parseIdParam, parseOrThrow, requiredText } from '../http/validate.js';
import { currentUser, requireAuth, type AuthUser } from '../middleware/auth.js';
import { assertPetBelongsToUser } from './pets.js';

export const consultRouter = Router();

const DOCTOR_COLUMNS = `
  id,
  name,
  specialty,
  experience_years as "experienceYears",
  rating,
  is_online        as "isOnline",
  fee,
  avatar_url       as "avatarUrl"
`;

const CONSULTATION_COLUMNS = `
  c.id,
  c.pet_id     as "petId",
  c.doctor_id  as "doctorId",
  c.fee,
  c.status,
  c.created_at as "createdAt",
  d.name       as "doctorName",
  d.specialty  as "doctorSpecialty",
  d.avatar_url as "doctorAvatarUrl",
  p.name       as "petName"
`;

const createConsultationSchema = z.object({
  doctorId: z.string().uuid('ID dokter harus UUID.'),
  petId: z.string().uuid('ID hewan harus UUID.').nullish(),
});

const sendMessageSchema = z.object({
  body: requiredText(2000, 'Isi pesan'),
  recommendedProductId: z.string().uuid('ID produk harus UUID.').nullish(),
});

/**
 * Memastikan user boleh mengakses percakapan ini, dan menentukan
 * dia bicara sebagai pemilik hewan atau sebagai dokter.
 */
async function resolveParticipant(
  consultationId: string,
  user: AuthUser,
): Promise<{ isOwner: boolean }> {
  const row = await queryOne<{ ownerId: string; doctorUserId: string | null }>(
    `select c.owner_id as "ownerId", d.user_id as "doctorUserId"
     from consultations c
     join vet_doctors d on d.id = c.doctor_id
     where c.id = $1`,
    [consultationId],
  );
  if (!row) throw notFound('Konsultasi tidak ditemukan.');

  if (row.ownerId === user.id) return { isOwner: true };
  if (row.doctorUserId && row.doctorUserId === user.id) return { isOwner: false };

  throw forbidden('Kamu bukan peserta konsultasi ini.');
}

/** GET /api/consult/doctors - publik, dipakai layar pilih dokter. */
consultRouter.get('/doctors', async (_req, res) => {
  const doctors = await query(
    `select ${DOCTOR_COLUMNS}
     from vet_doctors
     order by is_online desc, rating desc nulls last, name`,
  );
  res.json({ doctors });
});

/** GET /api/consult/doctors/:id - publik. */
consultRouter.get('/doctors/:id', async (req, res) => {
  const doctorId = parseIdParam(req.params.id, 'ID dokter');

  const doctor = await queryOne(
    `select ${DOCTOR_COLUMNS} from vet_doctors where id = $1`,
    [doctorId],
  );
  if (!doctor) throw notFound('Dokter tidak ditemukan.');

  res.json({ doctor });
});

/** GET /api/consult/consultations - konsultasi milik sendiri. */
consultRouter.get('/consultations', requireAuth, async (req, res) => {
  const user = currentUser(req);

  const consultations = await query(
    `select ${CONSULTATION_COLUMNS}
     from consultations c
     join vet_doctors d on d.id = c.doctor_id
     left join pets p   on p.id = c.pet_id
     where c.owner_id = $1
     order by c.created_at desc`,
    [user.id],
  );

  res.json({ consultations });
});

/**
 * POST /api/consult/consultations
 * Biaya konsultasi diambil dari tabel dokter, tidak dari request.
 */
consultRouter.post('/consultations', requireAuth, async (req, res) => {
  const user = currentUser(req);
  const input = parseOrThrow(createConsultationSchema, req.body);

  if (input.petId) {
    await assertPetBelongsToUser(input.petId, user.id);
  }

  const doctor = await queryOne<{ fee: number }>(
    'select fee from vet_doctors where id = $1',
    [input.doctorId],
  );
  if (!doctor) throw notFound('Dokter tidak ditemukan.');

  const created = await queryOne<{ id: string }>(
    `insert into consultations (owner_id, pet_id, doctor_id, fee)
     values ($1, $2, $3, $4)
     returning id`,
    [user.id, input.petId ?? null, input.doctorId, doctor.fee],
  );
  if (!created) throw badRequest('Gagal membuat konsultasi.');

  const consultation = await queryOne(
    `select ${CONSULTATION_COLUMNS}
     from consultations c
     join vet_doctors d on d.id = c.doctor_id
     left join pets p   on p.id = c.pet_id
     where c.id = $1`,
    [created.id],
  );

  res.status(201).json({ consultation });
});

/** GET /api/consult/consultations/:id/messages */
consultRouter.get('/consultations/:id/messages', requireAuth, async (req, res) => {
  const user = currentUser(req);
  const consultationId = parseIdParam(req.params.id, 'ID konsultasi');
  await resolveParticipant(consultationId, user);

  const messages = await query(
    `select m.id,
            m.is_from_user           as "isFromUser",
            m.body,
            m.recommended_product_id as "recommendedProductId",
            m.sent_at                as "sentAt",
            p.name                   as "recommendedProductName",
            p.price                  as "recommendedProductPrice",
            p.image_url              as "recommendedProductImageUrl"
     from chat_messages m
     left join products p on p.id = m.recommended_product_id
     where m.consultation_id = $1
     order by m.sent_at`,
    [consultationId],
  );

  res.json({ messages });
});

/** POST /api/consult/consultations/:id/messages */
consultRouter.post('/consultations/:id/messages', requireAuth, async (req, res) => {
  const user = currentUser(req);
  const consultationId = parseIdParam(req.params.id, 'ID konsultasi');
  const { isOwner } = await resolveParticipant(consultationId, user);
  const input = parseOrThrow(sendMessageSchema, req.body);

  const message = await queryOne(
    `insert into chat_messages (consultation_id, is_from_user, body, recommended_product_id)
     values ($1, $2, $3, $4)
     returning id,
               is_from_user           as "isFromUser",
               body,
               recommended_product_id as "recommendedProductId",
               sent_at                as "sentAt"`,
    [consultationId, isOwner, input.body, input.recommendedProductId ?? null],
  );

  res.status(201).json({ message });
});

/** POST /api/consult/consultations/:id/close - tandai konsultasi selesai. */
consultRouter.post('/consultations/:id/close', requireAuth, async (req, res) => {
  const user = currentUser(req);
  const consultationId = parseIdParam(req.params.id, 'ID konsultasi');
  await resolveParticipant(consultationId, user);

  const consultation = await queryOne<{ id: string; status: string }>(
    `update consultations
     set status = 'completed'
     where id = $1 and status <> 'completed'
     returning id, status`,
    [consultationId],
  );
  if (!consultation) throw badRequest('Konsultasi ini sudah selesai.');

  res.json({ consultation });
});
