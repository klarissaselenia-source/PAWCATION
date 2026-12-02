/**
 * Membaca dan memeriksa konfigurasi dari file .env.
 *
 * Server sengaja GAGAL START kalau ada konfigurasi penting yang salah.
 * Itu lebih baik daripada jalan dengan JWT_SECRET contoh, yang berarti
 * siapa pun bisa membuat token login palsu.
 */
import 'dotenv/config';

function readRequired(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Konfigurasi ${name} belum diisi. Salin backend/.env.example jadi backend/.env lalu isi nilainya.`,
    );
  }
  return value;
}

function readPort(): number {
  const raw = process.env.PORT?.trim();
  if (!raw) return 4000;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT harus angka 1-65535, dapatnya "${raw}".`);
  }
  return port;
}

const jwtSecret = readRequired('JWT_SECRET');

if (jwtSecret.length < 32) {
  throw new Error(
    'JWT_SECRET terlalu pendek (minimal 32 karakter). Bikin yang acak:\n' +
      '  node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"',
  );
}

if (jwtSecret.startsWith('ganti_dengan')) {
  throw new Error('JWT_SECRET masih memakai nilai contoh dari .env.example. Ganti dulu.');
}

export const config = {
  nodeEnv: process.env.NODE_ENV?.trim() ?? 'development',
  port: readPort(),
  databaseUrl: readRequired('DATABASE_URL'),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN?.trim() ?? '7d',

  /** Origin yang boleh memanggil API dari browser. Flutter di HP tidak terkena CORS. */
  corsOrigins: (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0),

  /** Hanya diteruskan ke klien lewat GET /health; backend ini tidak memanggil Pawbot. */
  pawbotUrl: process.env.PAWBOT_URL?.trim() ?? null,
} as const;

export const isProduction = config.nodeEnv === 'production';
