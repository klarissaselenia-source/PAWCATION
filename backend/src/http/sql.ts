/**
 * Pembantu menyusun query UPDATE untuk endpoint PATCH.
 *
 * Nama kolom TIDAK boleh datang dari request. Yang dipakai hanya
 * nama kolom yang ditulis sendiri di kode route, sedangkan NILAI-nya
 * selalu lewat parameter $1, $2, ... Jadi body request tidak bisa
 * menyentuh struktur SQL-nya.
 */
import { badRequest } from './errors.js';

export interface UpdateParts {
  /** Potongan "kolom = $1, kolom2 = $2" siap ditempel setelah SET. */
  setClause: string;
  /** Nilai untuk $1, $2, ... sesuai urutan setClause. */
  values: unknown[];
  /** Nomor parameter berikutnya yang masih bebas dipakai, misalnya untuk WHERE. */
  nextIndex: number;
}

/**
 * Menyusun bagian SET dari UPDATE, hanya untuk field yang benar-benar
 * dikirim (nilainya bukan `undefined`). Jadi PATCH yang cuma mengirim
 * satu field tidak akan menimpa field lain jadi null.
 */
export function buildUpdate(
  columns: Record<string, unknown>,
  startIndex = 1,
): UpdateParts {
  const fragments: string[] = [];
  const values: unknown[] = [];
  let index = startIndex;

  for (const [column, value] of Object.entries(columns)) {
    if (value === undefined) continue;
    fragments.push(`${column} = $${index}`);
    values.push(value);
    index += 1;
  }

  if (fragments.length === 0) {
    throw badRequest('Tidak ada field yang diubah.');
  }

  return { setClause: fragments.join(', '), values, nextIndex: index };
}
