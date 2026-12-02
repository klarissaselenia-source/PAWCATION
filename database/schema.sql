-- Pawcation database schema (DRAFT) for Supabase / PostgreSQL
-- Diturunkan dari mobile/lib/models/pawcation_models.dart

-- ========== Users ==========
create table profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null,
  phone       text,
  avatar_url  text,
  created_at  timestamptz not null default now()
);

-- ========== Pets ==========
create table pets (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references profiles(id) on delete cascade,
  name        text not null,
  species     text not null,           -- Kucing, Anjing, ...
  breed       text,
  birth_date  date,
  weight_kg   numeric(5,2),
  avatar_url  text,
  created_at  timestamptz not null default now()
);

create table medical_records (
  id          uuid primary key default gen_random_uuid(),
  pet_id      uuid not null references pets(id) on delete cascade,
  record_date date not null,
  title       text not null,           -- Vaksin, Pemeriksaan, ...
  notes       text,
  vet_name    text
);

-- ========== Pet Hotel ==========
create table hotel_rooms (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  subtitle         text,
  price_per_night  integer not null,   -- Rupiah
  facilities       text[] not null default '{}',
  badge            text
);

create type booking_status as enum ('pending', 'confirmed', 'checked_in', 'completed', 'cancelled');

create table hotel_bookings (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references profiles(id) on delete cascade,
  pet_id      uuid not null references pets(id) on delete cascade,
  room_id     uuid not null references hotel_rooms(id),
  check_in    date not null,
  check_out   date not null check (check_out > check_in),
  total_price integer not null,
  status      booking_status not null default 'pending',
  created_at  timestamptz not null default now()
);

-- ========== Vet Consultation ==========
create table vet_doctors (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  specialty        text,
  experience_years integer,
  rating           numeric(2,1),
  is_online        boolean not null default false,
  fee              integer not null
);

create table consultations (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references profiles(id) on delete cascade,
  pet_id      uuid references pets(id) on delete set null,
  doctor_id   uuid not null references vet_doctors(id),
  status      booking_status not null default 'pending',
  created_at  timestamptz not null default now()
);

create table chat_messages (
  id                     uuid primary key default gen_random_uuid(),
  consultation_id        uuid not null references consultations(id) on delete cascade,
  is_from_user           boolean not null,
  body                   text not null,
  recommended_product_id uuid,
  sent_at                timestamptz not null default now()
);

-- ========== Marketplace ==========
create table products (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  category     text not null,
  price        integer not null,
  weight_label text,
  rating       numeric(2,1),
  badge        text,
  image_url    text
);

alter table chat_messages
  add foreign key (recommended_product_id) references products(id) on delete set null;

create table cart_items (
  owner_id    uuid not null references profiles(id) on delete cascade,
  product_id  uuid not null references products(id) on delete cascade,
  quantity    integer not null default 1 check (quantity > 0),
  selected    boolean not null default true,
  primary key (owner_id, product_id)
);

create type payment_status as enum ('unpaid', 'paid', 'failed', 'refunded');

create table orders (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references profiles(id) on delete cascade,
  total_price    integer not null,
  payment_status payment_status not null default 'unpaid',
  created_at     timestamptz not null default now()
);

create table order_items (
  order_id    uuid not null references orders(id) on delete cascade,
  product_id  uuid not null references products(id),
  quantity    integer not null check (quantity > 0),
  unit_price  integer not null,
  primary key (order_id, product_id)
);

-- ========== Schedule / Agenda ==========
create type agenda_status as enum ('confirmed', 'scheduled', 'reminder');

create table agenda_items (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references profiles(id) on delete cascade,
  pet_id      uuid references pets(id) on delete cascade,
  title       text not null,
  starts_at   timestamptz not null,
  location    text,
  person      text,
  note        text,
  status      agenda_status not null default 'scheduled'
);

-- ========== Pet Taxi ==========
create table taxi_bookings (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references profiles(id) on delete cascade,
  pet_id          uuid not null references pets(id) on delete cascade,
  pickup_address  text not null,
  dropoff_address text not null,
  pickup_at       timestamptz not null,
  price           integer not null,
  status          booking_status not null default 'pending',
  created_at      timestamptz not null default now()
);

-- ========== Row Level Security (Supabase) ==========
-- Setiap pengguna hanya bisa membaca/mengubah datanya sendiri.
alter table profiles        enable row level security;
alter table pets            enable row level security;
alter table hotel_bookings  enable row level security;
alter table consultations   enable row level security;
alter table cart_items      enable row level security;
alter table orders          enable row level security;
alter table agenda_items    enable row level security;
alter table taxi_bookings   enable row level security;

create policy "own profile"   on profiles       for all using (id = auth.uid())       with check (id = auth.uid());
create policy "own pets"      on pets           for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "own hotel"     on hotel_bookings for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "own consult"   on consultations  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "own cart"      on cart_items     for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "own orders"    on orders         for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "own agenda"    on agenda_items   for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "own taxi"      on taxi_bookings  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Tabel turunan: akses lewat induknya
alter table medical_records enable row level security;
alter table chat_messages   enable row level security;
alter table order_items     enable row level security;

create policy "own medical" on medical_records for all
  using (exists (select 1 from pets p where p.id = pet_id and p.owner_id = auth.uid()));
create policy "own chat" on chat_messages for all
  using (exists (select 1 from consultations c where c.id = consultation_id and c.owner_id = auth.uid()));
create policy "own order items" on order_items for all
  using (exists (select 1 from orders o where o.id = order_id and o.owner_id = auth.uid()));

-- Katalog publik: semua orang boleh baca
alter table hotel_rooms enable row level security;
alter table vet_doctors enable row level security;
alter table products    enable row level security;
create policy "public read rooms"    on hotel_rooms for select using (true);
create policy "public read doctors"  on vet_doctors for select using (true);
create policy "public read products" on products    for select using (true);
