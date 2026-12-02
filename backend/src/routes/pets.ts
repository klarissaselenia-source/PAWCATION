/**
 * Data hewan milik user, beserta rekam medisnya.
 *
 * Setiap query punya `owner_id = $user` di WHERE-nya. Jadi kalau ada
 * yang menebak UUID hewan orang lain, hasilnya 404, bukan data bocor.
 */
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { notFound } from '../http/errors.js';
import { buildUpdate } from '../http/sql.js';
import {
  dateOnlySchema,
  optionalText,
  parseIdParam,
  parseOrThrow,
  requiredText,
} from '../http/validate.js';
import { currentUser, requireAuth } from '../middleware/auth.js';

export const petsRouter = Router();

petsRouter.use(requireAuth);

const PET_COLUMNS = `
  id,
  owner_id   as "ownerId",
  name,
  species,
  breed,
  birth_date as "birthDate",
  weight_kg  as "weightKg",
  avatar_url as "avatarUrl",
  created_at as "createdAt"
`;

const weightSchema = z
  .number()
  .positive('Berat harus lebih dari 0.')
  .max(999.99, 'Berat terlalu besar.')
  .nullish()
  .transform((value) => value ?? null);

const createPetSchema = z.object({
  name: requiredText(80, 'Nama hewan'),
  species: requiredText(40, 'Jenis hewan'),
  breed: optionalText(80),
  birthDate: dateOnlySchema.nullish().transform((value) => value ?? null),
  weightKg: weightSchema,
  avatarUrl: optionalText(500),
});

const updatePetSchema = z.object({
  name: requiredText(80, 'Nama hewan').optional(),
  species: requiredText(40, 'Jenis hewan').optional(),
  breed: optionalText(80).optional(),
  birthDate: dateOnlySchema.nullish().optional(),
  weightKg: weightSchema.optional(),
  avatarUrl: optionalText(500).optional(),
});

const medicalRecordSchema = z.object({
  recordDate: dateOnlySchema,
  title: requiredText(120, 'Judul catatan'),
  notes: optionalText(2000),
  vetName: optionalText(120),
});

/** Dipakai route lain (hotel, taxi) untuk memastikan hewan itu milik si pemanggil. */
export async function assertPetBelongsToUser(petId: string, userId: string): Promise<void> {
  const row = await queryOne<{ id: string }>(
    'select id from pets where id = $1 and owner_id = $2',
    [petId, userId],
  );
  if (!row) throw notFound('Hewan tidak ditemukan di akunmu.');
}

/** GET /api/pets */
petsRouter.get('/', async (req, res) => {
  const user = currentUser(req);
  const pets = await query(
    `select ${PET_COLUMNS} from pets where owner_id = $1 order by created_at`,
    [user.id],
  );
  res.json({ pets });
});

/** POST /api/pets */
petsRouter.post('/', async (req, res) => {
  const user = currentUser(req);
  const input = parseOrThrow(createPetSchema, req.body);

  const pet = await queryOne(
    `insert into pets (owner_id, name, species, breed, birth_date, weight_kg, avatar_url)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning ${PET_COLUMNS}`,
    [
      user.id,
      input.name,
      input.species,
      input.breed,
      input.birthDate,
      input.weightKg,
      input.avatarUrl,
    ],
  );

  res.status(201).json({ pet });
});

/** GET /api/pets/:id */
petsRouter.get('/:id', async (req, res) => {
  const user = currentUser(req);
  const petId = parseIdParam(req.params.id, 'ID hewan');

  const pet = await queryOne(
    `select ${PET_COLUMNS} from pets where id = $1 and owner_id = $2`,
    [petId, user.id],
  );
  if (!pet) throw notFound('Hewan tidak ditemukan di akunmu.');

  res.json({ pet });
});

/** PATCH /api/pets/:id */
petsRouter.patch('/:id', async (req, res) => {
  const user = currentUser(req);
  const petId = parseIdParam(req.params.id, 'ID hewan');
  const input = parseOrThrow(updatePetSchema, req.body);

  const update = buildUpdate({
    name: input.name,
    species: input.species,
    breed: input.breed,
    birth_date: input.birthDate,
    weight_kg: input.weightKg,
    avatar_url: input.avatarUrl,
  });

  const pet = await queryOne(
    `update pets set ${update.setClause}
     where id = $${update.nextIndex} and owner_id = $${update.nextIndex + 1}
     returning ${PET_COLUMNS}`,
    [...update.values, petId, user.id],
  );
  if (!pet) throw notFound('Hewan tidak ditemukan di akunmu.');

  res.json({ pet });
});

/** DELETE /api/pets/:id */
petsRouter.delete('/:id', async (req, res) => {
  const user = currentUser(req);
  const petId = parseIdParam(req.params.id, 'ID hewan');

  const deleted = await queryOne<{ id: string }>(
    'delete from pets where id = $1 and owner_id = $2 returning id',
    [petId, user.id],
  );
  if (!deleted) throw notFound('Hewan tidak ditemukan di akunmu.');

  res.json({ ok: true });
});

/** GET /api/pets/:id/medical-records */
petsRouter.get('/:id/medical-records', async (req, res) => {
  const user = currentUser(req);
  const petId = parseIdParam(req.params.id, 'ID hewan');
  await assertPetBelongsToUser(petId, user.id);

  const records = await query(
    `select id,
            pet_id      as "petId",
            record_date as "recordDate",
            title,
            notes,
            vet_name    as "vetName",
            created_at  as "createdAt"
     from medical_records
     where pet_id = $1
     order by record_date desc`,
    [petId],
  );

  res.json({ records });
});

/** POST /api/pets/:id/medical-records */
petsRouter.post('/:id/medical-records', async (req, res) => {
  const user = currentUser(req);
  const petId = parseIdParam(req.params.id, 'ID hewan');
  await assertPetBelongsToUser(petId, user.id);

  const input = parseOrThrow(medicalRecordSchema, req.body);

  const record = await queryOne(
    `insert into medical_records (pet_id, record_date, title, notes, vet_name)
     values ($1, $2, $3, $4, $5)
     returning id,
               pet_id      as "petId",
               record_date as "recordDate",
               title,
               notes,
               vet_name    as "vetName",
               created_at  as "createdAt"`,
    [petId, input.recordDate, input.title, input.notes, input.vetName],
  );

  res.status(201).json({ record });
});
