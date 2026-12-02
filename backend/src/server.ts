/**
 * Titik start server.
 *
 * Koneksi database diuji dulu sebelum port dibuka, supaya salah
 * password atau database belum dibuat langsung kelihatan di terminal,
 * bukan baru muncul saat request pertama dari HP.
 */
import { createApp } from './app.js';
import { config } from './config.js';
import { assertDatabaseReachable, pool } from './db.js';

async function main(): Promise<void> {
  try {
    await assertDatabaseReachable();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[start] Tidak bisa terhubung ke PostgreSQL:', message);
    console.error('[start] Periksa DATABASE_URL di backend/.env dan pastikan service Postgres jalan.');
    process.exit(1);
  }

  const app = createApp();

  /**
   * Bind ke 0.0.0.0 supaya bisa dijangkau HP di Wi-Fi yang sama
   * (Flutter di perangkat asli tidak bisa menjangkau 127.0.0.1 laptop).
   * Karena terbuka di jaringan lokal, semua endpoint data wajib lewat
   * JWT -- itu sudah dipasang di tiap router.
   */
  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`[start] Pawcation API jalan di http://localhost:${config.port}`);
    console.log(`[start] Cek kesehatan: http://localhost:${config.port}/health`);
    console.log('[start] Dari HP, ganti localhost dengan IP LAN laptop ini.');
  });

  /** Tutup server dan pool dengan rapi supaya tidak ada koneksi menggantung. */
  const shutdown = (signal: string): void => {
    console.log(`\n[stop] Menerima ${signal}, menutup server...`);
    server.close(() => {
      void pool.end().then(() => {
        console.log('[stop] Selesai.');
        process.exit(0);
      });
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void main();
