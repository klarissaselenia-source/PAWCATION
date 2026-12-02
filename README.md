# 🐾 Pawcation

Aplikasi mobile untuk perawatan, penitipan, dan kesehatan anabul (hewan peliharaan).
Proyek mata kuliah **UX**: desain UI/UX diubah menjadi kode dengan bantuan AI.

Fitur: Pet Hotel, Konsultasi Dokter Hewan (chat), Marketplace + Keranjang, Jadwal & Agenda,
Live Cam, Pet Taxi, Rekam Medis, Login/Register, dan Akun.

## Struktur Repo

| Folder | Isi | Status |
|---|---|---|
| [`mobile/`](mobile/) | Aplikasi mobile **Flutter (Dart)**, aplikasi utama | UI selesai, masih data dummy |
| [`web-prototype/`](web-prototype/) | Prototipe web React + Vite (hasil Google AI Studio) | Referensi desain |
| [`backend/`](backend/) | Rencana backend | Belum dibuat |
| [`database/`](database/) | Skema database PostgreSQL / Supabase | Draft skema |
| [`docs/design/`](docs/design/) | Screenshot desain UI/UX | Referensi |

## Tech Stack

- **Mobile:** Flutter 3 / Dart 3
- **Database:** PostgreSQL via [Supabase](https://supabase.com) (rencana)
- **Backend:** Supabase (Auth, REST otomatis, Storage, Realtime). Lihat [`backend/README.md`](backend/README.md)

## Menjalankan Aplikasi Mobile

```bash
cd mobile
flutter create .      # sekali saja, membuat folder android/ ios/ web/
flutter pub get
flutter run -d chrome # atau emulator Android/iOS
```

## Menjalankan Prototipe Web

```bash
cd web-prototype
npm install
npm run dev           # http://localhost:3000
```

## Alur Kerja Git Tim

1. Jangan commit langsung ke `main`. Buat branch: `feat/nama-fitur`, `fix/nama-bug`, `docs/...`, `chore/...`.
2. Pesan commit pakai format [Conventional Commits](https://www.conventionalcommits.org): `feat: tambah layar pet hotel`.
3. Buka Pull Request ke `main`, minta minimal 1 anggota review, lalu merge.
4. Jangan pernah commit file `.env` atau API key.
