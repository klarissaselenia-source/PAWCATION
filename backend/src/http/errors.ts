/**
 * Satu kelas error untuk semua kegagalan yang "disengaja"
 * (data tidak valid, belum login, bukan pemilik data, dsb).
 *
 * Route cukup `throw badRequest('...')`, nanti middleware error
 * yang mengubahnya jadi response JSON. Jadi tidak ada route yang
 * perlu menulis res.status(...).json(...) untuk kasus gagal.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, details?: unknown): AppError =>
  new AppError(400, 'bad_request', message, details);

export const unauthorized = (message = 'Kamu belum login.'): AppError =>
  new AppError(401, 'unauthorized', message);

export const forbidden = (message = 'Kamu tidak punya akses ke data ini.'): AppError =>
  new AppError(403, 'forbidden', message);

export const notFound = (message = 'Data tidak ditemukan.'): AppError =>
  new AppError(404, 'not_found', message);

export const conflict = (message: string, details?: unknown): AppError =>
  new AppError(409, 'conflict', message, details);
