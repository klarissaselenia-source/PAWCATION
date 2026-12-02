/**
 * Penanganan error terpusat.
 *
 * Semua response gagal berbentuk sama, jadi Flutter cuma perlu satu
 * cara membaca error:
 *   { "error": { "code": "...", "message": "...", "details": ... } }
 *
 * Pesan error internal (termasuk teks SQL) tidak pernah dikirim ke
 * klien saat production, karena isinya bisa membocorkan struktur
 * database. Detail lengkapnya masuk ke log server.
 */
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../http/errors.js';
import { isProduction } from '../config.js';

/** Error dari driver Postgres membawa kode SQLSTATE 5 karakter. */
interface DatabaseError {
  code?: string;
  constraint?: string;
  detail?: string;
  message?: string;
}

function isDatabaseError(error: unknown): error is DatabaseError {
  return typeof error === 'object' && error !== null && 'code' in error;
}

/**
 * Mengubah pelanggaran constraint database jadi pesan yang dimengerti user.
 * Ini lapisan kedua: validasi sudah dilakukan di zod, tapi constraint
 * database adalah yang terakhir dan tidak bisa dilewati (misal dua
 * request mendaftar email sama di waktu yang hampir bersamaan).
 */
function translateDatabaseError(error: DatabaseError): AppError | null {
  switch (error.code) {
    case '23505': // unique_violation
    case '23P01': // exclusion_violation
      if (error.constraint === 'users_email_lower_key') {
        return new AppError(409, 'email_taken', 'Email ini sudah terdaftar.');
      }
      return new AppError(409, 'conflict', 'Data ini sudah ada.', { constraint: error.constraint });

    case '23503': // foreign_key_violation
      return new AppError(400, 'invalid_reference', 'Data yang dirujuk tidak ada.', {
        constraint: error.constraint,
      });

    case '23514': // check_violation
      return new AppError(400, 'constraint_violation', 'Data tidak memenuhi aturan.', {
        constraint: error.constraint,
      });

    case '23502': // not_null_violation
      return new AppError(400, 'missing_field', 'Ada field wajib yang kosong.');

    case '22P02': // invalid_text_representation, biasanya UUID salah bentuk
      return new AppError(400, 'bad_request', 'Format ID tidak valid.');

    case 'ECONNREFUSED':
    case '57P03': // cannot_connect_now
      return new AppError(503, 'database_unavailable', 'Database sedang tidak bisa dihubungi.');

    default:
      return null;
  }
}

/** Alamat yang tidak terdaftar. Dipasang setelah semua route. */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'route_not_found',
      message: `Endpoint ${req.method} ${req.path} tidak ada.`,
    },
  });
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  // Kalau header sudah terkirim, Express harus menutup koneksi sendiri.
  if (res.headersSent) {
    next(error);
    return;
  }

  let appError: AppError;

  if (error instanceof AppError) {
    appError = error;
  } else if (isDatabaseError(error)) {
    appError =
      translateDatabaseError(error) ??
      new AppError(500, 'internal_error', 'Terjadi kesalahan di server.');
  } else if (error instanceof SyntaxError && 'body' in error) {
    // express.json() gagal membaca JSON yang dikirim.
    appError = new AppError(400, 'invalid_json', 'Body request bukan JSON yang valid.');
  } else {
    appError = new AppError(500, 'internal_error', 'Terjadi kesalahan di server.');
  }

  if (appError.status >= 500) {
    console.error('[error]', error);
  }

  const body: Record<string, unknown> = {
    code: appError.code,
    message: appError.message,
  };

  if (appError.details !== undefined) body.details = appError.details;

  // Di luar production, sertakan pesan asli supaya gampang debug.
  if (!isProduction && appError.status >= 500 && error instanceof Error) {
    body.cause = error.message;
  }

  res.status(appError.status).json({ error: body });
}
