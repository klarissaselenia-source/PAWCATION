/**
 * Pet Hotel: katalog kamar, pemesanan, dan live cam.
 *
 * Total harga dihitung di server dari harga kamar x jumlah malam.
 * Aplikasi tidak boleh mengirim total harga -- kalau boleh, harga
 * bisa diubah jadi nol dari sisi klien.
 */
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { badRequest, notFound } from '../http/errors.js';
import { dateOnlySchema, optionalText, parseIdParam, parseOrThrow } from '../http/validate.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { assertPetBelongsToUser } from './pets.js';

export const hotelRouter = Router();

const ROOM_COLUMNS = `
  id,
  name,
  subtitle,
  price_per_night as "pricePerNight",
  facilities,
  badge,
  image_url       as "imageUrl"
`;

const BOOKING_COLUMNS = `
  b.id,
  b.pet_id      as "petId",
  b.room_id     as "roomId",
  b.check_in    as "checkIn",
  b.check_out   as "checkOut",
  b.total_price as "totalPrice",
  b.notes,
  b.status,
  b.created_at  as "createdAt",
  p.name        as "petName",
  r.name        as "roomName",
  r.image_url   as "roomImageUrl"
`;

const createBookingSchema = z.object({
  petId: z.string().uuid('ID hewan harus UUID.'),
  roomId: z.string().uuid('ID kamar harus UUID.'),
  checkIn: dateOnlySchema,
  checkOut: dateOnlySchema,
  notes: optionalText(500),
});

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Jumlah malam antara dua tanggal. Dihitung di UTC supaya tidak terpengaruh zona waktu server. */
function countNights(checkIn: string, checkOut: string): number {
  const start = Date.parse(`${checkIn}T00:00:00Z`);
  const end = Date.parse(`${checkOut}T00:00:00Z`);
  return Math.round((end - start) / MS_PER_DAY);
}

/** GET /api/hotel/rooms - publik. */
hotelRouter.get('/rooms', async (_req, res) => {
  const rooms = await query(
    `select ${ROOM_COLUMNS} from hotel_rooms where is_active order by price_per_night`,
  );
  res.json({ rooms });
});

/** GET /api/hotel/rooms/:id - publik. */
hotelRouter.get('/rooms/:id', async (req, res) => {
  const roomId = parseIdParam(req.params.id, 'ID kamar');

  const room = await queryOne(
    `select ${ROOM_COLUMNS} from hotel_rooms where id = $1 and is_active`,
    [roomId],
  );
  if (!room) throw notFound('Kamar tidak ditemukan.');

  res.json({ room });
});

/**
 * GET /api/hotel/rooms/:id/cameras - layar Live Cam.
 *
 * Stream kamera hanya diberikan kalau user memang punya booking aktif
 * di kamar itu. Tanpa aturan ini, siapa pun yang login bisa mengintip
 * kandang hewan orang lain.
 */
hotelRouter.get('/rooms/:id/cameras', requireAuth, async (req, res) => {
  const user = currentUser(req);
  const roomId = parseIdParam(req.params.id, 'ID kamar');

  const booking = await queryOne<{ id: string }>(
    `select id from hotel_bookings
     where room_id = $1
       and owner_id = $2
       and status in ('confirmed', 'checked_in')
     limit 1`,
    [roomId, user.id],
  );
  if (!booking) {
    throw notFound('Kamu tidak punya booking aktif di kamar ini.');
  }

  const cameras = await query(
    `select id, room_id as "roomId", label, stream_url as "streamUrl"
     from hotel_cameras
     where room_id = $1 and is_active
     order by label`,
    [roomId],
  );

  res.json({ cameras });
});

/** GET /api/hotel/bookings - booking milik sendiri. */
hotelRouter.get('/bookings', requireAuth, async (req, res) => {
  const user = currentUser(req);

  const bookings = await query(
    `select ${BOOKING_COLUMNS}
     from hotel_bookings b
     join pets p        on p.id = b.pet_id
     join hotel_rooms r on r.id = b.room_id
     where b.owner_id = $1
     order by b.created_at desc`,
    [user.id],
  );

  res.json({ bookings });
});

/** POST /api/hotel/bookings */
hotelRouter.post('/bookings', requireAuth, async (req, res) => {
  const user = currentUser(req);
  const input = parseOrThrow(createBookingSchema, req.body);

  const nights = countNights(input.checkIn, input.checkOut);
  if (nights < 1) {
    throw badRequest('Tanggal check-out harus setelah check-in.');
  }
  if (nights > 60) {
    throw badRequest('Maksimal menginap 60 malam dalam satu booking.');
  }

  // Hewan harus milik si pemanggil, bukan sekadar UUID yang ada di database.
  await assertPetBelongsToUser(input.petId, user.id);

  const room = await queryOne<{ pricePerNight: number }>(
    'select price_per_night as "pricePerNight" from hotel_rooms where id = $1 and is_active',
    [input.roomId],
  );
  if (!room) throw notFound('Kamar tidak ditemukan.');

  const totalPrice = room.pricePerNight * nights;

  const created = await queryOne<{ id: string }>(
    `insert into hotel_bookings (owner_id, pet_id, room_id, check_in, check_out, total_price, notes)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning id`,
    [
      user.id,
      input.petId,
      input.roomId,
      input.checkIn,
      input.checkOut,
      totalPrice,
      input.notes,
    ],
  );
  if (!created) throw badRequest('Gagal membuat booking.');

  const booking = await queryOne(
    `select ${BOOKING_COLUMNS}
     from hotel_bookings b
     join pets p        on p.id = b.pet_id
     join hotel_rooms r on r.id = b.room_id
     where b.id = $1`,
    [created.id],
  );

  res.status(201).json({ booking, nights });
});

/**
 * POST /api/hotel/bookings/:id/cancel
 * Hanya booking yang belum check-in yang boleh dibatalkan; kondisi itu
 * dipaksa lewat WHERE, bukan diperiksa lalu di-update terpisah, supaya
 * tidak ada celah di antara keduanya.
 */
hotelRouter.post('/bookings/:id/cancel', requireAuth, async (req, res) => {
  const user = currentUser(req);
  const bookingId = parseIdParam(req.params.id, 'ID booking');

  const updated = await queryOne<{ id: string; status: string }>(
    `update hotel_bookings
     set status = 'cancelled'
     where id = $1 and owner_id = $2 and status in ('pending', 'confirmed')
     returning id, status`,
    [bookingId, user.id],
  );
  if (!updated) {
    throw notFound('Booking tidak ditemukan, atau statusnya sudah tidak bisa dibatalkan.');
  }

  res.json({ booking: updated });
});
