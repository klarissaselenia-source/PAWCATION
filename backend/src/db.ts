/**
 * Koneksi ke PostgreSQL.
 *
 * Semua query WAJIB memakai parameter ($1, $2, ...) dan tidak boleh
 * menempel nilai langsung ke string SQL. Itu yang menutup celah
 * SQL injection.
 */
import { Pool, type PoolClient, type QueryResultRow } from 'pg';
import { config } from './config.js';

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (error) => {
  // Koneksi idle yang mati tidak boleh menjatuhkan proses.
  console.error('[db] koneksi idle error:', error.message);
});

/** Jalankan query, kembalikan semua baris. */
export async function query<T extends QueryResultRow>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await pool.query<T>(sql, params);
  return result.rows;
}

/** Jalankan query, kembalikan baris pertama atau null kalau kosong. */
export async function queryOne<T extends QueryResultRow>(
  sql: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

/**
 * Jalankan beberapa query dalam satu transaksi.
 * Kalau salah satu gagal, semuanya dibatalkan (rollback).
 * Dipakai di checkout: bikin pesanan + kurangi stok harus menyatu.
 */
export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const result = await work(client);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

/** Dipanggil saat start supaya kesalahan koneksi ketahuan langsung, bukan saat request pertama. */
export async function assertDatabaseReachable(): Promise<void> {
  await query('select 1');
}
