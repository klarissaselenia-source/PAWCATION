/**
 * Keranjang belanja.
 *
 * Harga tidak disimpan di keranjang -- selalu diambil dari tabel
 * products saat dibaca, jadi kalau harga berubah, keranjang ikut
 * ter-update. Harga baru "dibekukan" nanti saat checkout.
 */
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne } from '../db.js';
import { badRequest, notFound } from '../http/errors.js';
import { parseIdParam, parseOrThrow } from '../http/validate.js';
import { currentUser, requireAuth } from '../middleware/auth.js';

export const cartRouter = Router();

cartRouter.use(requireAuth);

const MAX_QUANTITY = 99;

const addItemSchema = z.object({
  productId: z.string().uuid('ID produk harus UUID.'),
  quantity: z.number().int().min(1).max(MAX_QUANTITY).default(1),
});

const updateItemSchema = z.object({
  quantity: z.number().int().min(1).max(MAX_QUANTITY).optional(),
  selected: z.boolean().optional(),
});

interface CartRow {
  productId: string;
  name: string;
  category: string;
  price: number;
  weightLabel: string | null;
  imageUrl: string | null;
  stock: number;
  quantity: number;
  selected: boolean;
}

async function readCart(userId: string) {
  const items = await query<CartRow>(
    `select c.product_id    as "productId",
            p.name,
            p.category,
            p.price,
            p.weight_label  as "weightLabel",
            p.image_url     as "imageUrl",
            p.stock,
            c.quantity,
            c.selected
     from cart_items c
     join products p on p.id = c.product_id
     where c.owner_id = $1
     order by c.added_at`,
    [userId],
  );

  const selected = items.filter((item) => item.selected);
  const subtotal = selected.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return {
    items,
    summary: {
      itemCount: items.length,
      selectedCount: selected.length,
      /** Dalam Rupiah, integer. Dihitung di server supaya tidak bisa dimanipulasi klien. */
      subtotal,
    },
  };
}

/** GET /api/cart */
cartRouter.get('/', async (req, res) => {
  const user = currentUser(req);
  res.json(await readCart(user.id));
});

/**
 * POST /api/cart
 * Produk yang sudah ada di keranjang tidak jadi baris baru, tapi
 * quantity-nya ditambah (lihat primary key gabungan di skema).
 */
cartRouter.post('/', async (req, res) => {
  const user = currentUser(req);
  const input = parseOrThrow(addItemSchema, req.body);

  const product = await queryOne<{ stock: number }>(
    'select stock from products where id = $1 and is_active',
    [input.productId],
  );
  if (!product) throw notFound('Produk tidak ditemukan.');
  if (product.stock < input.quantity) {
    throw badRequest(`Stok tinggal ${product.stock}.`);
  }

  await query(
    `insert into cart_items (owner_id, product_id, quantity)
     values ($1, $2, $3)
     on conflict (owner_id, product_id)
     do update set quantity = least(cart_items.quantity + excluded.quantity, $4),
                   selected = true`,
    [user.id, input.productId, input.quantity, MAX_QUANTITY],
  );

  res.status(201).json(await readCart(user.id));
});

/** PATCH /api/cart/:productId - ubah jumlah atau centang pilih. */
cartRouter.patch('/:productId', async (req, res) => {
  const user = currentUser(req);
  const productId = parseIdParam(req.params.productId, 'ID produk');
  const input = parseOrThrow(updateItemSchema, req.body);

  if (input.quantity === undefined && input.selected === undefined) {
    throw badRequest('Tidak ada field yang diubah.');
  }

  if (input.quantity !== undefined) {
    const product = await queryOne<{ stock: number }>(
      'select stock from products where id = $1',
      [productId],
    );
    if (!product) throw notFound('Produk tidak ditemukan.');
    if (product.stock < input.quantity) {
      throw badRequest(`Stok tinggal ${product.stock}.`);
    }
  }

  const updated = await queryOne<{ productId: string }>(
    `update cart_items
     set quantity = coalesce($3, quantity),
         selected = coalesce($4, selected)
     where owner_id = $1 and product_id = $2
     returning product_id as "productId"`,
    [user.id, productId, input.quantity ?? null, input.selected ?? null],
  );
  if (!updated) throw notFound('Produk ini tidak ada di keranjangmu.');

  res.json(await readCart(user.id));
});

/** DELETE /api/cart/:productId */
cartRouter.delete('/:productId', async (req, res) => {
  const user = currentUser(req);
  const productId = parseIdParam(req.params.productId, 'ID produk');

  const deleted = await queryOne<{ productId: string }>(
    `delete from cart_items
     where owner_id = $1 and product_id = $2
     returning product_id as "productId"`,
    [user.id, productId],
  );
  if (!deleted) throw notFound('Produk ini tidak ada di keranjangmu.');

  res.json(await readCart(user.id));
});

/** DELETE /api/cart - kosongkan keranjang. */
cartRouter.delete('/', async (req, res) => {
  const user = currentUser(req);
  await query('delete from cart_items where owner_id = $1', [user.id]);
  res.json(await readCart(user.id));
});
