/**
 * Autentikasi berbasis JWT.
 *
 * Inti keamanannya: identitas user SELALU diambil dari token
 * (`req.user.id`), tidak pernah dari body atau query. Kalau
 * `owner_id` boleh dikirim dari aplikasi, siapa pun bisa membaca
 * dan mengubah data orang lain cuma dengan mengganti satu angka.
 */
import type { NextFunction, Request, Response } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { config } from '../config.js';
import { forbidden, unauthorized } from '../http/errors.js';

export type UserRole = 'customer' | 'vet' | 'admin';

export interface AuthUser {
  id: string;
  role: UserRole;
}

interface TokenPayload {
  sub: string;
  role: UserRole;
}

const ROLES: readonly UserRole[] = ['customer', 'vet', 'admin'];

/** Membuat token login. Isinya hanya id dan role, tidak ada data pribadi. */
export function signAccessToken(user: AuthUser): string {
  const options: SignOptions = {
    expiresIn: config.jwtExpiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign({ sub: user.id, role: user.role } satisfies TokenPayload, config.jwtSecret, options);
}

function readBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;

  const [scheme, token] = header.split(' ');
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim() || null;
}

function verifyToken(token: string): AuthUser {
  let decoded: unknown;
  try {
    decoded = jwt.verify(token, config.jwtSecret);
  } catch (error) {
    const message =
      error instanceof jwt.TokenExpiredError
        ? 'Sesi login sudah kedaluwarsa, silakan login lagi.'
        : 'Token login tidak valid.';
    throw unauthorized(message);
  }

  if (typeof decoded !== 'object' || decoded === null) {
    throw unauthorized('Token login tidak valid.');
  }

  const payload = decoded as Partial<TokenPayload>;
  if (typeof payload.sub !== 'string' || !payload.role || !ROLES.includes(payload.role)) {
    throw unauthorized('Token login tidak valid.');
  }

  return { id: payload.sub, role: payload.role };
}

/** Wajib login. Request tanpa token yang sah ditolak 401 sebelum menyentuh database. */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = readBearerToken(req);
  if (!token) {
    next(unauthorized('Request ini butuh header Authorization: Bearer <token>.'));
    return;
  }

  try {
    req.user = verifyToken(token);
    next();
  } catch (error) {
    next(error);
  }
}

/** Login opsional: dipakai endpoint publik yang isinya berbeda kalau user login. */
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = readBearerToken(req);
  if (!token) {
    next();
    return;
  }

  try {
    req.user = verifyToken(token);
    next();
  } catch {
    // Token rusak pada endpoint publik diperlakukan seperti belum login.
    next();
  }
}

/** Batasi endpoint ke role tertentu, misalnya hanya admin yang boleh mengubah katalog. */
export function requireRole(...allowed: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      next(unauthorized());
      return;
    }
    if (!allowed.includes(user.role)) {
      next(forbidden('Role akunmu tidak boleh mengakses ini.'));
      return;
    }
    next();
  };
}

/**
 * Mengambil user yang sedang login.
 * Dipakai di dalam route yang sudah dipasang requireAuth, jadi
 * seharusnya selalu ada; pemeriksaan ini jaring pengaman kalau
 * suatu saat ada route yang lupa memasang middleware-nya.
 */
export function currentUser(req: Request): AuthUser {
  const user = req.user;
  if (!user) throw unauthorized();
  return user;
}
