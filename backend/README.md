# Backend

Belum ada kode backend. Semua data di aplikasi masih dummy (`mobile/lib/data/dummy_data.dart`).

## Rekomendasi: Supabase dulu, tanpa server sendiri

Supabase adalah PostgreSQL yang sudah dilengkapi:

- **Auth**: login/register email (layar Login & Register)
- **REST API otomatis** dari tabel: tidak perlu menulis endpoint CRUD
- **Storage**: foto hewan, avatar
- **Realtime**: chat konsultasi dokter hewan

Flutter memakai paket [`supabase_flutter`](https://pub.dev/packages/supabase_flutter) untuk bicara langsung ke Supabase.
Keamanan diatur dengan **Row Level Security (RLS)** di database (sudah ada di `database/schema.sql`).

Server sendiri (misalnya Node/Express atau Dart Frog) baru diperlukan untuk logika yang tidak boleh
di aplikasi, misalnya callback payment gateway. Itu bisa ditulis sebagai **Supabase Edge Function**
di folder ini nanti.
