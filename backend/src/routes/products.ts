/**
 * Katalog produk marketplace. Hanya baca, dan terbuka tanpa login
 * karena isinya memang untuk dilihat semua orang.
 *
 * Yang ditampilkan dibatasi `is_active`, jadi produk yang ditarik dari
 * penjualan tidak muncul tapi riwayat pesanan lama tetap utuh.
 */
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { notFound } from '../http/errors.js';
import { parseIdParam, parseOrThrow } from '../http/validate.js';

export const productsRouter = Router();

const PRODUCT_COLUMNS = `
  id,
  name,
  category,
  price,
  weight_label as "weightLabel",
  rating,
  badge,
  image_url    as "imageUrl",
  stock,
  created_at   as "createdAt"
`;

const listQuerySchema = z.object({
  category: z.string().trim().max(60).optional(),
  search: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

/**
 * GET /api/products?category=Makanan&search=royal&limit=20&offset=0
 *
 * Pencarian pakai ILIKE dengan nilai tetap lewat parameter, dan tanda
 * % ditempel di parameter, bukan di string SQL-nya.
 */
productsRouter.get('/', async (req, res) => {
  const input = parseOrThrow(listQuerySchema, req.query);

  const conditions = ['is_active'];
  const values: unknown[] = [];

  if (input.category) {
    values.push(input.category);
    conditions.push(`category = $${values.length}`);
  }

  if (input.search) {
    values.push(`%${input.search}%`);
    conditions.push(`name ilike $${values.length}`);
  }

  values.push(input.limit, input.offset);

  const products = await query(
    `select ${PRODUCT_COLUMNS}
     from products
     where ${conditions.join(' and ')}
     order by name
     limit $${values.length - 1} offset $${values.length}`,
    values,
  );

  res.json({ products });
});

/** GET /api/products/categories - dipakai filter di layar marketplace. */
productsRouter.get('/categories', async (_req, res) => {
  const rows = await query<{ category: string; total: string }>(
    `select category, count(*)::text as total
     from products
     where is_active
     group by category
     order by category`,
  );

  res.json({
    categories: rows.map((row) => ({ name: row.category, total: Number(row.total) })),
  });
});

/** GET /api/products/:id */
productsRouter.get('/:id', async (req, res) => {
  const productId = parseIdParam(req.params.id, 'ID produk');

  const product = await queryOne(
    `select ${PRODUCT_COLUMNS} from products where id = $1 and is_active`,
    [productId],
  );
  if (!product) throw notFound('Produk tidak ditemukan.');

  res.json({ product });
});
