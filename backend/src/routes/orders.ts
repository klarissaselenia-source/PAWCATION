/**
 * Pesanan dan pembayaran.
 *
 * Checkout berjalan dalam SATU transaksi: bikin pesanan, simpan harga
 * saat itu, kurangi stok, dan hapus item dari keranjang. Kalau satu
 * langkah gagal, semuanya dibatalkan -- jadi tidak mungkin ada pesanan
 * yang stoknya tidak terpotong, atau stok terpotong tanpa pesanan.
 */
import { Router } from 'express';
import { z } from 'zod';
import { query, queryOne, withTransaction } from '../db.js';
import { badRequest, notFound } from '../http/errors.js';
import { parseIdParam, parseOrThrow, requiredText } from '../http/validate.js';
import { currentUser, requireAuth } from '../middleware/auth.js';

export const ordersRouter = Router();

ordersRouter.use(requireAuth);

const payOrderSchema = z.object({
  paymentMethod: requiredText(60, 'Metode pembayaran'),
});

interface OrderRow {
  id: string;
  totalPrice: number;
  paymentMethod: string | null;
  paymentStatus: 'unpaid' | 'paid' | 'failed' | 'refunded';
  paidAt: string | null;
  createdAt: string;
}

const ORDER_COLUMNS = `
  id,
  total_price    as "totalPrice",
  payment_method as "paymentMethod",
  payment_status as "paymentStatus",
  paid_at        as "paidAt",
  created_at     as "createdAt"
`;

async function readOrderItems(orderId: string) {
  return query(
    `select i.product_id   as "productId",
            i.quantity,
            i.unit_price   as "unitPrice",
            (i.quantity * i.unit_price) as "lineTotal",
            p.name,
            p.image_url    as "imageUrl"
     from order_items i
     join products p on p.id = i.product_id
     where i.order_id = $1
     order by p.name`,
    [orderId],
  );
}

/**
 * POST /api/orders/checkout
 * Mengubah item keranjang yang dicentang jadi satu pesanan.
 */
ordersRouter.post('/checkout', async (req, res) => {
  const user = currentUser(req);

  const result = await withTransaction(async (client) => {
    /**
     * `for update of p` mengunci baris produk sampai transaksi selesai.
     * Tanpa ini, dua checkout bersamaan untuk stok terakhir bisa
     * lolos dua-duanya dan stok jadi minus.
     */
    const cart = await client.query<{
      productId: string;
      name: string;
      price: number;
      stock: number;
      quantity: number;
      isActive: boolean;
    }>(
      `select c.product_id as "productId",
              p.name,
              p.price,
              p.stock,
              c.quantity,
              p.is_active  as "isActive"
       from cart_items c
       join products p on p.id = c.product_id
       where c.owner_id = $1 and c.selected
       order by p.name
       for update of p`,
      [user.id],
    );

    const items = cart.rows;
    if (items.length === 0) {
      throw badRequest('Tidak ada item yang dicentang di keranjang.');
    }

    const unavailable = items.find((item) => !item.isActive);
    if (unavailable) {
      throw badRequest(`Produk "${unavailable.name}" sudah tidak dijual.`);
    }

    const outOfStock = items.find((item) => item.stock < item.quantity);
    if (outOfStock) {
      throw badRequest(
        `Stok "${outOfStock.name}" tinggal ${outOfStock.stock}, diminta ${outOfStock.quantity}.`,
      );
    }

    const totalPrice = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

    const orderResult = await client.query<OrderRow>(
      `insert into orders (owner_id, total_price)
       values ($1, $2)
       returning ${ORDER_COLUMNS}`,
      [user.id, totalPrice],
    );

    const order = orderResult.rows[0];
    if (!order) throw badRequest('Gagal membuat pesanan.');

    for (const item of items) {
      // unit_price dibekukan di sini supaya riwayat pesanan tidak
      // berubah kalau harga produk diubah nanti.
      await client.query(
        `insert into order_items (order_id, product_id, quantity, unit_price)
         values ($1, $2, $3, $4)`,
        [order.id, item.productId, item.quantity, item.price],
      );

      await client.query('update products set stock = stock - $1 where id = $2', [
        item.quantity,
        item.productId,
      ]);
    }

    await client.query('delete from cart_items where owner_id = $1 and selected', [user.id]);

    return order;
  });

  res.status(201).json({
    order: result,
    items: await readOrderItems(result.id),
  });
});

/** GET /api/orders - riwayat pesanan sendiri. */
ordersRouter.get('/', async (req, res) => {
  const user = currentUser(req);

  const orders = await query(
    `select ${ORDER_COLUMNS},
            (select count(*) from order_items i where i.order_id = orders.id)::int as "itemCount"
     from orders
     where owner_id = $1
     order by created_at desc`,
    [user.id],
  );

  res.json({ orders });
});

/** GET /api/orders/:id */
ordersRouter.get('/:id', async (req, res) => {
  const user = currentUser(req);
  const orderId = parseIdParam(req.params.id, 'ID pesanan');

  const order = await queryOne<OrderRow>(
    `select ${ORDER_COLUMNS} from orders where id = $1 and owner_id = $2`,
    [orderId, user.id],
  );
  if (!order) throw notFound('Pesanan tidak ditemukan.');

  res.json({ order, items: await readOrderItems(order.id) });
});

/**
 * POST /api/orders/:id/pay
 *
 * Ini simulasi pembayaran untuk demo, bukan payment gateway sungguhan.
 * Syarat "masih unpaid" dipaksa di WHERE, jadi pesanan yang sudah
 * dibayar tidak bisa dibayar dua kali.
 */
ordersRouter.post('/:id/pay', async (req, res) => {
  const user = currentUser(req);
  const orderId = parseIdParam(req.params.id, 'ID pesanan');
  const input = parseOrThrow(payOrderSchema, req.body);

  const order = await queryOne<OrderRow>(
    `update orders
     set payment_method = $3,
         payment_status = 'paid',
         paid_at = now()
     where id = $1 and owner_id = $2 and payment_status = 'unpaid'
     returning ${ORDER_COLUMNS}`,
    [orderId, user.id, input.paymentMethod],
  );
  if (!order) {
    throw notFound('Pesanan tidak ditemukan, atau statusnya sudah bukan belum-dibayar.');
  }

  res.json({ order, items: await readOrderItems(order.id) });
});
