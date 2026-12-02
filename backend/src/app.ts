/**
 * Perakitan aplikasi Express.
 *
 * Dipisah dari server.ts supaya app-nya bisa diimpor untuk testing
 * tanpa ikut membuka port.
 */
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { agendaRouter } from './routes/agenda.js';
import { authRouter } from './routes/auth.js';
import { cartRouter } from './routes/cart.js';
import { consultRouter } from './routes/consult.js';
import { hotelRouter } from './routes/hotel.js';
import { ordersRouter } from './routes/orders.js';
import { petsRouter } from './routes/pets.js';
import { productsRouter } from './routes/products.js';
import { taxiRouter } from './routes/taxi.js';

export function createApp() {
  const app = express();

  // Jangan bocorkan "X-Powered-By: Express" ke penyerang.
  app.disable('x-powered-by');

  // Header keamanan standar (nosniff, frameguard, HSTS, dll).
  app.use(helmet());

  /**
   * CORS hanya berlaku untuk pemanggil dari browser (prototipe web).
   * Request dari aplikasi Flutter di HP tidak punya Origin, jadi
   * `!origin` diizinkan. Daftar origin diambil dari .env, bukan '*',
   * supaya situs lain tidak bisa memakai API ini dengan token user.
   */
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} tidak diizinkan.`));
      },
      credentials: true,
    }),
  );

  // Batas 1 MB: cukup untuk JSON biasa, tapi menutup body raksasa
  // yang dikirim cuma untuk membebani server.
  app.use(express.json({ limit: '1mb' }));

  /**
   * GET /health - dipakai untuk memastikan server hidup, dan memberi
   * tahu aplikasi di mana service Pawbot berada. Tidak ada data
   * sensitif di sini.
   */
  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'pawcation-backend',
      env: config.nodeEnv,
      pawbotUrl: config.pawbotUrl,
      time: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/pets', petsRouter);
  app.use('/api/hotel', hotelRouter);
  app.use('/api/consult', consultRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/agenda', agendaRouter);
  app.use('/api/taxi', taxiRouter);

  // Dua ini harus paling bawah, setelah semua route terdaftar.
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
