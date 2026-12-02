/**
 * Pet Taxi: antar-jemput hewan.
 *
 * Tarif dihitung di server dari konstanta di bawah, bukan dikirim
 * aplikasi. Belum ada hitungan jarak sungguhan (butuh data peta),
 * jadi untuk sekarang tarifnya flat -- tapi letaknya sudah benar,
 * di server, sehingga nanti cukup ganti isi fungsinya.
 */
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { badRequest, notFound } from '../http/errors.js';
import { parseIdParam, parseOrThrow, requiredText, timestampSchema } from '../http/validate.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { assertPetBelongsToUser } from './pets.js';

export const taxiRouter = Router();

taxiRouter.use(requireAuth);

/** Tarif dasar antar-jemput dalam Rupiah. */
const BASE_FARE = 35_000;

const TAXI_COLUMNS = `
  t.id,
  t.pet_id          as "petId",
  t.pickup_address  as "pickupAddress",
  t.dropoff_address as "dropoffAddress",
  t.pickup_at       as "pickupAt",
  t.price,
  t.status,
  t.created_at      as "createdAt",
  p.name            as "petName"
`;

const createTaxiSchema = z
  .object({
    petId: z.string().uuid('ID hewan harus UUID.'),
    pickupAddress: requiredText(300, 'Alamat penjemputan'),
    dropoffAddress: requiredText(300, 'Alamat tujuan'),
    pickupAt: timestampSchema,
  })
  .refine((input) => input.pickupAddress !== input.dropoffAddress, {
    message: 'Alamat penjemputan dan tujuan tidak boleh sama.',
    path: ['dropoffAddress'],
  });

function calculateFare(): number {
  return BASE_FARE;
}

/** GET /api/taxi/bookings */
taxiRouter.get('/bookings', async (req, res) => {
  const user = currentUser(req);

  const bookings = await query(
    `select ${TAXI_COLUMNS}
     from taxi_bookings t
     join pets p on p.id = t.pet_id
     where t.owner_id = $1
     order by t.pickup_at desc`,
    [user.id],
  );

  res.json({ bookings });
});

/** POST /api/taxi/bookings */
taxiRouter.post('/bookings', async (req, res) => {
  const user = currentUser(req);
  const input = parseOrThrow(createTaxiSchema, req.body);

  // Penjemputan tidak boleh di masa lalu.
  if (Date.parse(input.pickupAt) < Date.now() - 60_000) {
    throw badRequest('Waktu penjemputan sudah lewat.');
  }

  await assertPetBelongsToUser(input.petId, user.id);

  const created = await queryOne<{ id: string }>(
    `insert into taxi_bookings (owner_id, pet_id, pickup_address, dropoff_address, pickup_at, price)
     values ($1, $2, $3, $4, $5, $6)
     returning id`,
    [
      user.id,
      input.petId,
      input.pickupAddress,
      input.dropoffAddress,
      input.pickupAt,
      calculateFare(),
    ],
  );
  if (!created) throw badRequest('Gagal membuat pesanan pet taxi.');

  const booking = await queryOne(
    `select ${TAXI_COLUMNS}
     from taxi_bookings t
     join pets p on p.id = t.pet_id
     where t.id = $1`,
    [created.id],
  );

  res.status(201).json({ booking });
});

/** POST /api/taxi/bookings/:id/cancel */
taxiRouter.post('/bookings/:id/cancel', async (req, res) => {
  const user = currentUser(req);
  const bookingId = parseIdParam(req.params.id, 'ID pesanan');

  const booking = await queryOne<{ id: string; status: string }>(
    `update taxi_bookings
     set status = 'cancelled'
     where id = $1 and owner_id = $2 and status in ('pending', 'confirmed')
     returning id, status`,
    [bookingId, user.id],
  );
  if (!booking) {
    throw notFound('Pesanan tidak ditemukan, atau statusnya sudah tidak bisa dibatalkan.');
  }

  res.json({ booking });
});
