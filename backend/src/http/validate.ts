/**
 * Pemeriksaan bentuk data yang masuk, pakai zod.
 *
 * Aturannya: apa pun yang datang dari aplikasi dianggap tidak dipercaya
 * sampai lolos schema di sini. Field yang tidak dikenal dibuang, bukan
 * diteruskan ke query.
 */
import { z } from 'zod';
import { badRequest } from './errors.js';

/** Jalankan schema. Kalau gagal, lempar 400 berisi daftar field yang salah. */
export function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;

  const details = result.error.issues.map((issue) => ({
    field: issue.path.join('.') || '(body)',
    message: issue.message,
  }));
  throw badRequest('Data yang dikirim tidak valid.', details);
}

/**
 * Email: regex sederhana, bukan RFC lengkap.
 * Disimpan huruf kecil supaya cocok dengan unique index
 * `users_email_lower_key` di database.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email terlalu panjang.')
  .regex(EMAIL_PATTERN, 'Format email tidak benar.');

/**
 * Password minimal 8 karakter. bcrypt hanya memakai 72 byte pertama,
 * jadi dibatasi 72 supaya tidak ada kejutan "password panjang tapi
 * bagian belakangnya diabaikan".
 */
export const passwordSchema = z
  .string()
  .min(8, 'Password minimal 8 karakter.')
  .max(72, 'Password maksimal 72 karakter.');

export const uuidSchema = z.string().uuid('ID harus berupa UUID.');

/** Teks wajib isi, otomatis dibuang spasi di ujung. */
export const requiredText = (max: number, label: string) =>
  z.string().trim().min(1, `${label} wajib diisi.`).max(max, `${label} terlalu panjang.`);

/** Teks opsional: string kosong dianggap null, bukan string kosong di database. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value.length === 0 ? null : value))
    .nullish()
    .transform((value) => value ?? null);

/** Tanggal format YYYY-MM-DD. Dibiarkan string karena kolomnya `date`, bukan `timestamptz`. */
export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus format YYYY-MM-DD.')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Tanggal tidak valid.');

/** Waktu lengkap (ISO 8601) untuk kolom timestamptz. */
export const timestampSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Waktu harus format ISO 8601.');

/** Rupiah: integer, tidak negatif. Uang tidak pernah disimpan sebagai float. */
export const rupiahSchema = z
  .number()
  .int('Harga harus bilangan bulat Rupiah.')
  .min(0, 'Harga tidak boleh negatif.');

/** Mengambil parameter :id dari URL dan memastikan bentuknya UUID. */
export function parseIdParam(value: unknown, label = 'ID'): string {
  const result = uuidSchema.safeParse(value);
  if (!result.success) throw badRequest(`${label} pada alamat tidak valid.`);
  return result.data;
}
