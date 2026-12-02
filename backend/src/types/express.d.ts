import type { AuthUser } from '../middleware/auth.js';

/**
 * Menambahkan `req.user` ke tipe Request milik Express.
 * Isinya diambil dari JWT oleh middleware requireAuth, BUKAN dari body.
 */
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
