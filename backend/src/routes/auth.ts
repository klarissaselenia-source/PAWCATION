/**
 * Register, login, dan profil user sendiri.
 *
 * Password disimpan sebagai hash bcrypt, tidak pernah apa adanya, dan
 * tidak pernah dikirim balik ke klien dalam bentuk apa pun.
 */
import { Router } from 'express';
import { compare, hash } from 'bcryptjs';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { badRequest, notFound, unauthorized } from '../http/errors.js';
import { buildUpdate } from '../http/sql.js';
import {
  emailSchema,
  optionalText,
  parseOrThrow,
  passwordSchema,
  requiredText,
} from '../http/validate.js';
import { currentUser, requireAuth, signAccessToken, type UserRole } from '../middleware/auth.js';

export const authRouter = Router();

/** Jumlah putaran bcrypt. 12 adalah kompromi lazim antara aman dan tidak lambat. */
const BCRYPT_ROUNDS = 12;

/** Kolom user yang aman dikirim ke klien. password_hash sengaja tidak ada di sini. */
const USER_COLUMNS = `
  id,
  email,
  full_name  as "fullName",
  phone,
  avatar_url as "avatarUrl",
  role,
  created_at as "createdAt"
`;

interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: UserRole;
  createdAt: string;
}

const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  fullName: requiredText(120, 'Nama'),
  phone: optionalText(32),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password wajib diisi.'),
});

const updateProfileSchema = z.object({
  fullName: requiredText(120, 'Nama').optional(),
  phone: optionalText(32).optional(),
  avatarUrl: optionalText(500).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Password sekarang wajib diisi.'),
  newPassword: passwordSchema,
});

/**
 * POST /api/auth/register
 * Role selalu dipaksa 'customer'. Ini penting: kalau role boleh dikirim
 * dari aplikasi, siapa pun bisa mendaftar sebagai admin.
 */
authRouter.post('/register', async (req, res) => {
  const input = parseOrThrow(registerSchema, req.body);
  const passwordHash = await hash(input.password, BCRYPT_ROUNDS);

  const rows = await query<PublicUser>(
    `insert into users (email, password_hash, full_name, phone, role)
     values ($1, $2, $3, $4, 'customer')
     returning ${USER_COLUMNS}`,
    [input.email, passwordHash, input.fullName, input.phone],
  );

  const user = rows[0];
  if (!user) throw badRequest('Gagal membuat akun.');

  res.status(201).json({
    token: signAccessToken({ id: user.id, role: user.role }),
    user,
  });
});

/**
 * POST /api/auth/login
 * Email salah dan password salah dibalas pesan yang sama, supaya
 * tidak bisa dipakai menebak email mana yang terdaftar.
 */
authRouter.post('/login', async (req, res) => {
  const input = parseOrThrow(loginSchema, req.body);

  const row = await queryOne<PublicUser & { passwordHash: string }>(
    `select ${USER_COLUMNS}, password_hash as "passwordHash"
     from users
     where lower(email) = $1`,
    [input.email],
  );

  const invalid = unauthorized('Email atau password salah.');
  if (!row) throw invalid;

  const passwordMatches = await compare(input.password, row.passwordHash);
  if (!passwordMatches) throw invalid;

  const { passwordHash: _passwordHash, ...user } = row;

  res.json({
    token: signAccessToken({ id: user.id, role: user.role }),
    user,
  });
});

/** GET /api/auth/me - profil user yang sedang login. */
authRouter.get('/me', requireAuth, async (req, res) => {
  const user = currentUser(req);

  const row = await queryOne<PublicUser>(
    `select ${USER_COLUMNS} from users where id = $1`,
    [user.id],
  );
  if (!row) throw notFound('Akun ini sudah tidak ada.');

  res.json({ user: row });
});

/** PATCH /api/auth/me - ubah nama, nomor HP, atau foto profil. */
authRouter.patch('/me', requireAuth, async (req, res) => {
  const user = currentUser(req);
  const input = parseOrThrow(updateProfileSchema, req.body);

  const update = buildUpdate({
    full_name: input.fullName,
    phone: input.phone,
    avatar_url: input.avatarUrl,
  });

  const row = await queryOne<PublicUser>(
    `update users set ${update.setClause}
     where id = $${update.nextIndex}
     returning ${USER_COLUMNS}`,
    [...update.values, user.id],
  );
  if (!row) throw notFound('Akun ini sudah tidak ada.');

  res.json({ user: row });
});

/**
 * PATCH /api/auth/password
 * Password sekarang tetap diminta meskipun user sudah login, supaya
 * token yang dicuri tidak langsung bisa dipakai mengambil alih akun.
 */
authRouter.patch('/password', requireAuth, async (req, res) => {
  const user = currentUser(req);
  const input = parseOrThrow(changePasswordSchema, req.body);

  const row = await queryOne<{ passwordHash: string }>(
    'select password_hash as "passwordHash" from users where id = $1',
    [user.id],
  );
  if (!row) throw notFound('Akun ini sudah tidak ada.');

  const matches = await compare(input.currentPassword, row.passwordHash);
  if (!matches) throw unauthorized('Password sekarang salah.');

  const passwordHash = await hash(input.newPassword, BCRYPT_ROUNDS);
  await query('update users set password_hash = $1 where id = $2', [passwordHash, user.id]);

  res.json({ ok: true, message: 'Password berhasil diganti.' });
});
