-- =============================================================
-- Pawcation - Skema PostgreSQL
-- Target : PostgreSQL 14+ (diuji pada PostgreSQL 18)
-- Dipakai: backend Node + Express milik sendiri (bukan Supabase)
-- Sumber : mobile/lib/models/pawcation_models.dart
--
-- Cara jalanin:
--   createdb pawcation
--   psql -d pawcation -f database/schema.sql
--
-- Catatan izin akses:
--   Tidak ada Row Level Security di sini. Pemeriksaan "data ini
--   milik siapa" dilakukan di lapisan Express, dengan user_id
--   diambil dari JWT -- JANGAN PERNAH dari body request.
-- =============================================================

-- gen_random_uuid() sudah built-in sejak PostgreSQL 13, tidak perlu extension.

-- =============================================================
-- 0. ENUM
-- =============================================================

create type user_role      as enum ('customer', 'vet', 'admin');
create type booking_status as enum ('pending', 'confirmed', 'checked_in', 'completed', 'cancelled');
create type payment_status as enum ('unpaid', 'paid', 'failed', 'refunded');
create type agenda_status  as enum ('confirmed', 'scheduled', 'reminder');

-- =============================================================
-- 1. HELPER: auto-update kolom updated_at
-- =============================================================

create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- =============================================================
-- 2. USERS
-- Password TIDAK pernah disimpan apa adanya, hanya hash bcrypt.
-- =============================================================

create table users (
  id            uuid        primary key default gen_random_uuid(),
  email         text        not null,
  password_hash text        not null,
  full_name     text        not null,
  phone         text,
  avatar_url    text,
  role          user_role   not null default 'customer',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),

  constraint users_email_format check (position('@' in email) > 1),
  constraint users_name_not_blank check (length(btrim(full_name)) > 0)
);

-- Email unik tanpa peduli huruf besar/kecil: Budi@mail.com = budi@mail.com
create unique index users_email_lower_key on users (lower(email));

create trigger users_set_updated_at
  before update on users
  for each row execute function set_updated_at();

-- =============================================================
-- 3. PETS & REKAM MEDIS
-- =============================================================

create table pets (
  id         uuid        primary key default gen_random_uuid(),
  owner_id   uuid        not null references users(id) on delete cascade,
  name       text        not null,
  species    text        not null,                  -- Kucing, Anjing, ...
  breed      text,
  birth_date date,
  weight_kg  numeric(5,2) check (weight_kg is null or weight_kg > 0),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint pets_birth_not_future check (birth_date is null or birth_date <= current_date)
);

create index pets_owner_id_idx on pets (owner_id);

create trigger pets_set_updated_at
  before update on pets
  for each row execute function set_updated_at();

create table medical_records (
  id          uuid        primary key default gen_random_uuid(),
  pet_id      uuid        not null references pets(id) on delete cascade,
  record_date date        not null,
  title       text        not null,                 -- Vaksin, Pemeriksaan, ...
  notes       text,
  vet_name    text,
  created_at  timestamptz not null default now()
);

create index medical_records_pet_id_idx on medical_records (pet_id, record_date desc);

-- =============================================================
-- 4. PET HOTEL
-- Harga disimpan sebagai integer Rupiah (bukan numeric/float),
-- supaya tidak ada pembulatan aneh. Rupiah tidak punya sen.
-- =============================================================

create table hotel_rooms (
  id              uuid        primary key default gen_random_uuid(),
  name            text        not null,
  subtitle        text,
  price_per_night integer     not null check (price_per_night >= 0),
  facilities      text[]      not null default '{}',
  badge           text,
  image_url       text,
  is_active       boolean     not null default true,
  created_at      timestamptz not null default now()
);

create table hotel_bookings (
  id          uuid           primary key default gen_random_uuid(),
  owner_id    uuid           not null references users(id)       on delete cascade,
  pet_id      uuid           not null references pets(id)        on delete cascade,
  room_id     uuid           not null references hotel_rooms(id) on delete restrict,
  check_in    date           not null,
  check_out   date           not null,
  total_price integer        not null check (total_price >= 0),
  notes       text,
  status      booking_status not null default 'pending',
  created_at  timestamptz    not null default now(),
  updated_at  timestamptz    not null default now(),

  constraint hotel_bookings_date_order check (check_out > check_in)
);

create index hotel_bookings_owner_idx  on hotel_bookings (owner_id, created_at desc);
create index hotel_bookings_room_idx   on hotel_bookings (room_id, check_in);

create trigger hotel_bookings_set_updated_at
  before update on hotel_bookings
  for each row execute function set_updated_at();

-- =============================================================
-- 5. KONSULTASI DOKTER & CHAT
-- =============================================================

create table vet_doctors (
  id               uuid        primary key default gen_random_uuid(),
  user_id          uuid        references users(id) on delete set null,  -- kalau dokter punya akun login
  name             text        not null,
  specialty        text,
  experience_years integer     check (experience_years is null or experience_years >= 0),
  rating           numeric(2,1) check (rating is null or rating between 0 and 5),
  is_online        boolean     not null default false,
  fee              integer     not null check (fee >= 0),
  avatar_url       text,
  created_at       timestamptz not null default now()
);

create table consultations (
  id         uuid           primary key default gen_random_uuid(),
  owner_id   uuid           not null references users(id)       on delete cascade,
  pet_id     uuid           references pets(id)                 on delete set null,
  doctor_id  uuid           not null references vet_doctors(id) on delete restrict,
  fee        integer        not null check (fee >= 0),
  status     booking_status not null default 'pending',
  created_at timestamptz    not null default now(),
  updated_at timestamptz    not null default now()
);

create index consultations_owner_idx  on consultations (owner_id, created_at desc);
create index consultations_doctor_idx on consultations (doctor_id, status);

create trigger consultations_set_updated_at
  before update on consultations
  for each row execute function set_updated_at();

-- =============================================================
-- 6. MARKETPLACE
-- =============================================================

create table products (
  id           uuid        primary key default gen_random_uuid(),
  name         text        not null,
  category     text        not null,
  price        integer     not null check (price >= 0),
  weight_label text,
  rating       numeric(2,1) check (rating is null or rating between 0 and 5),
  badge        text,
  image_url    text,
  stock        integer     not null default 0 check (stock >= 0),
  is_active    boolean     not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index products_category_idx on products (category) where is_active;

create trigger products_set_updated_at
  before update on products
  for each row execute function set_updated_at();

-- chat_messages dibuat SETELAH products karena merujuk products.
create table chat_messages (
  id                     uuid        primary key default gen_random_uuid(),
  consultation_id        uuid        not null references consultations(id) on delete cascade,
  is_from_user           boolean     not null,
  body                   text        not null,
  recommended_product_id uuid        references products(id) on delete set null,
  sent_at                timestamptz not null default now(),

  constraint chat_messages_body_not_blank check (length(btrim(body)) > 0)
);

create index chat_messages_consultation_idx on chat_messages (consultation_id, sent_at);

-- =============================================================
-- 7. KERANJANG
-- Primary key gabungan (owner_id, product_id): satu produk hanya
-- muncul sekali per user, jadi "tambah lagi" = tambah quantity.
-- =============================================================

create table cart_items (
  owner_id   uuid        not null references users(id)    on delete cascade,
  product_id uuid        not null references products(id) on delete cascade,
  quantity   integer     not null default 1 check (quantity > 0),
  selected   boolean     not null default true,
  added_at   timestamptz not null default now(),

  primary key (owner_id, product_id)
);

-- =============================================================
-- 8. PESANAN
-- unit_price disimpan ulang di order_items supaya riwayat pesanan
-- tidak berubah kalau harga produk nanti diubah.
-- =============================================================

create table orders (
  id             uuid           primary key default gen_random_uuid(),
  owner_id       uuid           not null references users(id) on delete cascade,
  total_price    integer        not null check (total_price >= 0),
  payment_method text,
  payment_status payment_status not null default 'unpaid',
  paid_at        timestamptz,
  created_at     timestamptz    not null default now(),
  updated_at     timestamptz    not null default now(),

  constraint orders_paid_at_consistent
    check ((payment_status = 'paid') = (paid_at is not null))
);

create index orders_owner_idx on orders (owner_id, created_at desc);

create trigger orders_set_updated_at
  before update on orders
  for each row execute function set_updated_at();

create table order_items (
  order_id   uuid    not null references orders(id)   on delete cascade,
  product_id uuid    not null references products(id) on delete restrict,
  quantity   integer not null check (quantity > 0),
  unit_price integer not null check (unit_price >= 0),

  primary key (order_id, product_id)
);

-- =============================================================
-- 9. AGENDA / JADWAL
-- =============================================================

create table agenda_items (
  id         uuid          primary key default gen_random_uuid(),
  owner_id   uuid          not null references users(id) on delete cascade,
  pet_id     uuid          references pets(id)           on delete cascade,
  title      text          not null,
  starts_at  timestamptz   not null,
  location   text,
  person     text,
  note       text,
  status     agenda_status not null default 'scheduled',
  created_at timestamptz   not null default now(),
  updated_at timestamptz   not null default now()
);

create index agenda_items_owner_idx on agenda_items (owner_id, starts_at);

create trigger agenda_items_set_updated_at
  before update on agenda_items
  for each row execute function set_updated_at();

-- =============================================================
-- 10. PET TAXI
-- =============================================================

create table taxi_bookings (
  id              uuid           primary key default gen_random_uuid(),
  owner_id        uuid           not null references users(id) on delete cascade,
  pet_id          uuid           not null references pets(id)  on delete cascade,
  pickup_address  text           not null,
  dropoff_address text           not null,
  pickup_at       timestamptz    not null,
  price           integer        not null check (price >= 0),
  status          booking_status not null default 'pending',
  created_at      timestamptz    not null default now(),
  updated_at      timestamptz    not null default now(),

  constraint taxi_address_different check (btrim(pickup_address) <> btrim(dropoff_address))
);

create index taxi_bookings_owner_idx on taxi_bookings (owner_id, pickup_at desc);

create trigger taxi_bookings_set_updated_at
  before update on taxi_bookings
  for each row execute function set_updated_at();

-- =============================================================
-- 11. LIVE CAM
-- Layar live_cam_screen.dart: kamera di kandang hotel.
-- =============================================================

create table hotel_cameras (
  id         uuid        primary key default gen_random_uuid(),
  room_id    uuid        not null references hotel_rooms(id) on delete cascade,
  label      text        not null,
  stream_url text        not null,
  is_active  boolean     not null default true,
  created_at timestamptz not null default now()
);

create index hotel_cameras_room_idx on hotel_cameras (room_id) where is_active;
