/**
 * Agenda / jadwal (layar Schedule).
 * Isinya campuran: jadwal vaksin, grooming, booking hotel, dan lain-lain.
 */
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { notFound } from '../http/errors.js';
import { buildUpdate } from '../http/sql.js';
import {
  optionalText,
  parseIdParam,
  parseOrThrow,
  requiredText,
  timestampSchema,
} from '../http/validate.js';
import { currentUser, requireAuth } from '../middleware/auth.js';

export const agendaRouter = Router();

agendaRouter.use(requireAuth);

const AGENDA_COLUMNS = `
  a.id,
  a.pet_id     as "petId",
  a.title,
  a.starts_at  as "startsAt",
  a.location,
  a.person,
  a.note,
  a.status,
  a.created_at as "createdAt",
  p.name       as "petName"
`;

const statusSchema = z.enum(['confirmed', 'scheduled', 'reminder']);

const createAgendaSchema = z.object({
  petId: z.string().uuid('ID hewan harus UUID.').nullish(),
  title: requiredText(140, 'Judul agenda'),
  startsAt: timestampSchema,
  location: optionalText(200),
  person: optionalText(120),
  note: optionalText(1000),
  status: statusSchema.default('scheduled'),
});

const updateAgendaSchema = z.object({
  title: requiredText(140, 'Judul agenda').optional(),
  startsAt: timestampSchema.optional(),
  location: optionalText(200).optional(),
  person: optionalText(120).optional(),
  note: optionalText(1000).optional(),
  status: statusSchema.optional(),
});

const listQuerySchema = z.object({
  /** Saring agenda mulai dari waktu tertentu, misalnya hanya yang akan datang. */
  from: timestampSchema.optional(),
  to: timestampSchema.optional(),
});

/** GET /api/agenda?from=...&to=... */
agendaRouter.get('/', async (req, res) => {
  const user = currentUser(req);
  const input = parseOrThrow(listQuerySchema, req.query);

  const conditions = ['a.owner_id = $1'];
  const values: unknown[] = [user.id];

  if (input.from) {
    values.push(input.from);
    conditions.push(`a.starts_at >= $${values.length}`);
  }
  if (input.to) {
    values.push(input.to);
    conditions.push(`a.starts_at <= $${values.length}`);
  }

  const items = await query(
    `select ${AGENDA_COLUMNS}
     from agenda_items a
     left join pets p on p.id = a.pet_id
     where ${conditions.join(' and ')}
     order by a.starts_at`,
    values,
  );

  res.json({ items });
});

/** POST /api/agenda */
agendaRouter.post('/', async (req, res) => {
  const user = currentUser(req);
  const input = parseOrThrow(createAgendaSchema, req.body);

  /**
   * pet_id boleh null (agenda umum). Kalau diisi, hewannya harus
   * milik user ini -- dipaksa lewat subquery, bukan dipercaya dari body.
   */
  const created = await queryOne<{ id: string }>(
    `insert into agenda_items (owner_id, pet_id, title, starts_at, location, person, note, status)
     select $1,
            (select id from pets where id = $2 and owner_id = $1),
            $3, $4, $5, $6, $7, $8
     where $2::uuid is null
        or exists (select 1 from pets where id = $2 and owner_id = $1)
     returning id`,
    [
      user.id,
      input.petId ?? null,
      input.title,
      input.startsAt,
      input.location,
      input.person,
      input.note,
      input.status,
    ],
  );
  if (!created) throw notFound('Hewan tidak ditemukan di akunmu.');

  const item = await queryOne(
    `select ${AGENDA_COLUMNS}
     from agenda_items a
     left join pets p on p.id = a.pet_id
     where a.id = $1`,
    [created.id],
  );

  res.status(201).json({ item });
});

/** PATCH /api/agenda/:id */
agendaRouter.patch('/:id', async (req, res) => {
  const user = currentUser(req);
  const agendaId = parseIdParam(req.params.id, 'ID agenda');
  const input = parseOrThrow(updateAgendaSchema, req.body);

  const update = buildUpdate({
    title: input.title,
    starts_at: input.startsAt,
    location: input.location,
    person: input.person,
    note: input.note,
    status: input.status,
  });

  const updated = await queryOne<{ id: string }>(
    `update agenda_items set ${update.setClause}
     where id = $${update.nextIndex} and owner_id = $${update.nextIndex + 1}
     returning id`,
    [...update.values, agendaId, user.id],
  );
  if (!updated) throw notFound('Agenda tidak ditemukan di akunmu.');

  const item = await queryOne(
    `select ${AGENDA_COLUMNS}
     from agenda_items a
     left join pets p on p.id = a.pet_id
     where a.id = $1`,
    [updated.id],
  );

  res.json({ item });
});

/** DELETE /api/agenda/:id */
agendaRouter.delete('/:id', async (req, res) => {
  const user = currentUser(req);
  const agendaId = parseIdParam(req.params.id, 'ID agenda');

  const deleted = await queryOne<{ id: string }>(
    'delete from agenda_items where id = $1 and owner_id = $2 returning id',
    [agendaId, user.id],
  );
  if (!deleted) throw notFound('Agenda tidak ditemukan di akunmu.');

  res.json({ ok: true });
});
