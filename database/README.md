# Database

`schema.sql` adalah skema PostgreSQL untuk Pawcation, diturunkan dari model di
`mobile/lib/models/pawcation_models.dart`.

Skema ini dipakai bersama **backend Node + Express milik sendiri** (bukan Supabase).
Diuji untuk PostgreSQL 14+; versi di laptop developer saat ini PostgreSQL 18.

## Cara menjalankan

Ganti `<path-psql>` dengan lokasi `psql.exe` di mesinmu
(contoh di laptop Dzaky: `D:\PostgreSQL\17\data\bin\psql.exe`).

```powershell
# 1. Buat database
& "<path-psql>" -U postgres -c "CREATE DATABASE pawcation;"

# 2. Jalankan skema
& "<path-psql>" -U postgres -d pawcation -f database/schema.sql

# 3. Cek tabel sudah terbentuk
& "<path-psql>" -U postgres -d pawcation -c "\dt"
```

Kalau `psql` ingin dipakai tanpa path panjang, tambahkan folder `bin` PostgreSQL ke PATH Windows.

## Prinsip yang dipakai

**Izin akses ada di Express, bukan di database.** Tidak ada Row Level Security di skema ini.
Setiap endpoint mengambil `user_id` dari JWT, lalu memfilter query dengan `where owner_id = $1`.
Jangan pernah mengambil `owner_id` dari body request — itu membuat siapa pun bisa membaca data orang lain.

**Password hanya disimpan sebagai hash bcrypt** di `users.password_hash`. Tidak ada kolom password polos.

**Uang disimpan sebagai `integer` Rupiah**, bukan `numeric` atau `float`. Rupiah tidak punya sen,
dan `float` menimbulkan error pembulatan pada total harga.

**`order_items.unit_price` menyimpan ulang harga saat pembelian.** Kalau harga produk nanti diubah,
riwayat pesanan lama tetap menampilkan harga yang benar-benar dibayar.

## Tabel

| Tabel | Dari model | Layar Flutter |
|---|---|---|
| `users` | akun pengguna | `login_screen`, `register_screen`, `account_screen` |
| `pets` | `PetProfile` | `home_screen`, `pet_medical_screen` |
| `medical_records` | rekam medis | `pet_medical_screen` |
| `hotel_rooms`, `hotel_bookings` | `HotelRoom` | `pet_hotel_screen` |
| `hotel_cameras` | kamera kandang | `live_cam_screen` |
| `vet_doctors`, `consultations`, `chat_messages` | `VetDoctor`, `ChatMessage` | `vet_consult_screen`, `consult_chat_screen` |
| `products`, `cart_items`, `orders`, `order_items` | `ProductItem`, `CartEntry` | `marketplace_screen`, `cart_screen`, `payment_status_screen` |
| `agenda_items` | `AgendaItem` | `schedule_screen` |
| `taxi_bookings` | pet taxi | `pet_taxi_screen` |

Total 15 tabel dan 4 tipe enum (`user_role`, `booking_status`, `payment_status`, `agenda_status`).

## Belum ada

- **Data awal (seed).** Katalog `hotel_rooms`, `vet_doctors`, dan `products` masih kosong.
  Isinya bisa diambil dari `mobile/lib/data/dummy_data.dart` supaya tampilan aplikasi tidak kosong.
- **Migrasi bertahap.** Saat ini satu file `schema.sql` sekali jalan. Kalau nanti struktur berubah
  sering, pertimbangkan tool migrasi seperti `node-pg-migrate`.

## Pawbot tidak memakai database ini

Fitur Pawbot (chat AI + klasifikasi ras hewan) berjalan di service Python terpisah
(Flask + Gemini + TensorFlow), bukan lewat backend Node dan bukan lewat tabel di sini.
