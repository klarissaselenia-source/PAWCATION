# Backend Pawcation

REST API untuk aplikasi Pawcation. Node.js + TypeScript + Express 5 + PostgreSQL (driver `pg`, SQL mentah tanpa ORM).

Yang dipakai aplikasi Flutter (`mobile/`) untuk login dan semua datanya. Fitur AI (Pawbot) **tidak** ada di sini, dia service Python terpisah.

```
Flutter (mobile/)
   ├── auth + semua data  ->  backend ini  --SQL-->  PostgreSQL
   └── Pawbot (tanya AI)  ->  service Flask + Gemini (repo lain)
```

## Cara menjalankan

Butuh Node.js 20+ dan PostgreSQL 14+ yang sudah jalan.

```powershell
# 1. Siapkan database (sekali saja)
createdb pawcation
psql -d pawcation -f ../database/schema.sql

# 2. Konfigurasi
cd backend
Copy-Item .env.example .env
# buka .env, isi password Postgres dan JWT_SECRET
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # untuk JWT_SECRET

# 3. Install & jalankan
npm install
npm run dev        # mode development, auto-restart saat file diubah
```

Cek server hidup: buka <http://localhost:4000/health>.

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Jalan dengan auto-restart (tsx watch) |
| `npm run build` | Compile TypeScript ke `dist/` |
| `npm start` | Jalankan hasil build |
| `npm run typecheck` | Periksa tipe tanpa menghasilkan file |

### Menghubungkan dari HP

Server bind ke `0.0.0.0`, jadi HP di Wi-Fi yang sama bisa menjangkaunya. Cari IP LAN laptop (`ipconfig`), lalu jalankan Flutter dengan alamat itu:

```powershell
flutter run --dart-define=API_BASE_URL=http://192.168.x.x:4000
```

`localhost` tidak akan bekerja dari HP, karena itu merujuk ke HP-nya sendiri.

## Aturan keamanan yang dipakai

Lima hal ini berlaku di seluruh endpoint, bukan per fitur:

1. **Identitas selalu dari JWT, bukan dari request.** Setiap query punya `owner_id = <id dari token>` di `WHERE`-nya. Mengirim `ownerId` di body tidak berpengaruh apa pun.
2. **Password di-hash bcrypt** (12 putaran) dan tidak pernah ikut di response.
3. **Role dipaksa `customer` saat register.** Mengirim `role: "admin"` diabaikan.
4. **Harga dan tarif dihitung server.** Total booking hotel = harga kamar x jumlah malam; biaya konsultasi diambil dari tabel dokter; tarif pet taxi dari konstanta server. Aplikasi tidak bisa menentukan harga.
5. **Semua query pakai parameter `$1, $2`.** Nilai dari request tidak pernah ditempel ke string SQL.

Email salah dan password salah dibalas pesan identik (`401 Email atau password salah.`) supaya tidak bisa dipakai menebak email yang terdaftar.

## Bentuk response

Berhasil: objek JSON berisi data, misalnya `{ "pets": [...] }`.

Gagal: selalu bentuk yang sama, jadi Flutter cuma perlu satu cara membacanya.

```json
{
  "error": {
    "code": "bad_request",
    "message": "Data yang dikirim tidak valid.",
    "details": [{ "field": "email", "message": "Format email tidak benar." }]
  }
}
```

| Status | Arti |
|---|---|
| 400 | Data tidak valid / aturan bisnis dilanggar |
| 401 | Belum login, token salah, atau token kedaluwarsa |
| 403 | Login tapi bukan hak-nya (misalnya chat orang lain) |
| 404 | Tidak ada, **atau bukan milikmu** |
| 409 | Bentrok (email sudah terdaftar) |

Catatan: mengakses data orang lain dibalas **404, bukan 403**. Itu sengaja -- kalau dibalas 403, orang bisa tahu bahwa data dengan ID itu memang ada.

## Daftar endpoint

Semua di bawah `/api`. Yang bertanda 🔒 butuh header `Authorization: Bearer <token>`.

### Auth
| Method | Path | Fungsi |
|---|---|---|
| POST | `/auth/register` | Daftar akun, langsung dapat token |
| POST | `/auth/login` | Login, dapat token |
| GET | `/auth/me` 🔒 | Profil sendiri |
| PATCH | `/auth/me` 🔒 | Ubah nama / HP / avatar |
| PATCH | `/auth/password` 🔒 | Ganti password (wajib isi password sekarang) |

### Hewan & rekam medis
| Method | Path | Fungsi |
|---|---|---|
| GET | `/pets` 🔒 | Daftar hewan sendiri |
| POST | `/pets` 🔒 | Tambah hewan |
| GET · PATCH · DELETE | `/pets/:id` 🔒 | Detail / ubah / hapus |
| GET · POST | `/pets/:id/medical-records` 🔒 | Rekam medis |

### Pet Hotel
| Method | Path | Fungsi |
|---|---|---|
| GET | `/hotel/rooms` | Katalog kamar (publik) |
| GET | `/hotel/rooms/:id` | Detail kamar (publik) |
| GET | `/hotel/rooms/:id/cameras` 🔒 | Live cam, hanya kalau punya booking aktif di kamar itu |
| GET | `/hotel/bookings` 🔒 | Booking sendiri |
| POST | `/hotel/bookings` 🔒 | Booking baru (total harga dihitung server) |
| POST | `/hotel/bookings/:id/cancel` 🔒 | Batalkan |

### Konsultasi dokter
| Method | Path | Fungsi |
|---|---|---|
| GET | `/consult/doctors` | Daftar dokter (publik) |
| GET | `/consult/doctors/:id` | Detail dokter (publik) |
| GET · POST | `/consult/consultations` 🔒 | Riwayat / mulai konsultasi |
| GET · POST | `/consult/consultations/:id/messages` 🔒 | Chat |
| POST | `/consult/consultations/:id/close` 🔒 | Tandai selesai |

Arah pesan (`isFromUser`) ditentukan server dari siapa yang login, supaya user tidak bisa membuat pesan yang seolah datang dari dokter.

### Marketplace, keranjang, pesanan
| Method | Path | Fungsi |
|---|---|---|
| GET | `/products` | Katalog, bisa `?category=`, `?search=`, `?limit=`, `?offset=` |
| GET | `/products/categories` | Daftar kategori + jumlahnya |
| GET | `/products/:id` | Detail produk |
| GET | `/cart` 🔒 | Isi keranjang + subtotal |
| POST | `/cart` 🔒 | Tambah (produk sama = quantity bertambah) |
| PATCH · DELETE | `/cart/:productId` 🔒 | Ubah jumlah / centang, atau hapus |
| DELETE | `/cart` 🔒 | Kosongkan keranjang |
| POST | `/orders/checkout` 🔒 | Item tercentang jadi pesanan |
| GET | `/orders` 🔒 | Riwayat pesanan |
| GET | `/orders/:id` 🔒 | Detail + itemnya |
| POST | `/orders/:id/pay` 🔒 | Tandai dibayar (simulasi, bukan payment gateway) |

Checkout berjalan dalam satu transaksi dan mengunci baris produk (`for update`), jadi dua checkout bersamaan untuk stok terakhir tidak bisa lolos dua-duanya. Harga saat pembelian disimpan di `order_items.unit_price`, sehingga riwayat pesanan tidak berubah kalau harga produk diubah nanti.

### Agenda & Pet Taxi
| Method | Path | Fungsi |
|---|---|---|
| GET | `/agenda` 🔒 | Jadwal, bisa `?from=`&`?to=` (ISO 8601) |
| POST | `/agenda` 🔒 | Tambah agenda |
| PATCH · DELETE | `/agenda/:id` 🔒 | Ubah / hapus |
| GET | `/taxi/bookings` 🔒 | Pesanan pet taxi |
| POST | `/taxi/bookings` 🔒 | Pesan antar-jemput |
| POST | `/taxi/bookings/:id/cancel` 🔒 | Batalkan |

## Struktur folder

```
backend/
├── src/
│   ├── server.ts          titik start, uji koneksi DB sebelum buka port
│   ├── app.ts             perakitan Express (helmet, CORS, route, error)
│   ├── config.ts          baca & validasi .env, gagal start kalau salah
│   ├── db.ts              connection pool + helper query & transaksi
│   ├── http/              errors, validasi zod, penyusun UPDATE
│   ├── middleware/        auth JWT, error handler terpusat
│   └── routes/            satu file per fitur
├── .env.example           template konfigurasi (tanpa nilai rahasia)
└── package.json
```

## Status pengujian

Diuji terhadap PostgreSQL 18 di mesin lokal dengan 53 pemeriksaan end-to-end lewat HTTP (register, login, pets, booking hotel, keranjang, checkout, pembayaran, konsultasi, chat, agenda, pet taxi), termasuk pengujian akses silang: user lain tidak bisa membaca atau mengubah data user pertama. Semua lolos.

## Yang belum ada

- **Data katalog masih kosong.** Tabel `hotel_rooms`, `vet_doctors`, `products`, `hotel_cameras` belum terisi, jadi aplikasi akan tampil tanpa isi. Perlu `database/seed.sql`, bisa diturunkan dari `mobile/lib/data/dummy_data.dart`.
- **Flutter belum disambungkan.** Aplikasi masih memakai `dummy_data.dart`, belum ada satu pun panggilan HTTP.
- **Upload file belum ada.** `avatar_url` dan `image_url` menerima URL, belum ada endpoint unggah foto.
- **Chat belum realtime.** Pesan baru terlihat kalau layar memuat ulang. Kalau perlu realtime, tambahkan WebSocket (`ws` atau Socket.IO).
- **Pembayaran masih simulasi.** `POST /orders/:id/pay` langsung menandai lunas, tanpa payment gateway.
- **Belum ada rate limiting.** Untuk demo di jaringan lokal tidak masalah; kalau dipasang di internet, endpoint login perlu dibatasi agar tidak bisa dibombardir percobaan password.
