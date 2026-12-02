# Database

`schema.sql` adalah **draft** skema PostgreSQL yang diturunkan dari model di
`mobile/lib/models/pawcation_models.dart`. Bisa dipakai di Supabase atau PostgreSQL biasa.

## Pakai di Supabase

1. Buat project di [supabase.com](https://supabase.com).
2. Buka **SQL Editor**, tempel isi `schema.sql`, klik **Run**.
3. Ambil `Project URL` dan `anon key` dari **Project Settings > API** untuk aplikasi Flutter.

## Pakai di PostgreSQL lokal

Bagian RLS dan `auth.users` khusus Supabase. Untuk Postgres biasa, buat tabel `users` sendiri
dan hapus baris `alter table ... enable row level security` serta `create policy`.

## Tabel

| Tabel | Dari model | Layar |
|---|---|---|
| `profiles` | akun pengguna | Register, Account |
| `pets` | `PetProfile` | Home, Pet Medical |
| `medical_records` | rekam medis | Pet Medical |
| `hotel_rooms`, `hotel_bookings` | `HotelRoom` | Pet Hotel |
| `vet_doctors`, `consultations`, `chat_messages` | `VetDoctor`, `ChatMessage` | Vet Consult, Chat |
| `products`, `cart_items`, `orders`, `order_items` | `ProductItem`, `CartEntry` | Marketplace, Cart, Payment |
| `agenda_items` | `AgendaItem` | Schedule |
| `taxi_bookings` | pet taxi | Pet Taxi |
