# PTIJS Web App

PTIJS adalah web app full-stack untuk kebutuhan komunitas Pemuda Tridharma Indonesia Jakarta Selatan.

Stack utama:
- Frontend: React + TypeScript + Vite + Tailwind
- Backend: Node.js + Express
- Database: MySQL 8

Fitur yang sudah ada di codebase:
- Public pages
- Login / register
- Admin dashboard
- Member dashboard
- Attendance + QR scan
- Events
- Gallery
- Donations / donor flow
- Notifications

## Mode Jalankan

Ada 2 mode utama:

1. Development terpisah
2. Docker full-stack

## 1. Development Terpisah

### Database

Jalankan database lebih dulu:

```bash
docker compose up -d mysql phpmyadmin
```

Service:
- MySQL: `localhost:3307`
- phpMyAdmin: `http://localhost:8081`

### Backend

```bash
cd backend
npm install
npm run dev
```

Pastikan `backend/.env` sudah benar.

Contoh minimal:

```env
DB_HOST=127.0.0.1
DB_PORT=3307
DB_NAME=ptijs
DB_USER=ptijs_user
DB_PASSWORD=ptijs_pass

PORT=5000
NODE_ENV=development

JWT_SECRET=ganti-dengan-secret-yang-panjang-dan-aman
JWT_EXPIRE=7d

FRONTEND_URL=http://localhost:5173
FRONTEND_URLS=http://localhost:3000,http://localhost:5173,http://localhost:4173
```

### Frontend

```bash
npm install
npm run dev
```

Opsional root `.env`:

```env
# Docker full-stack / production-style Nginx proxy
VITE_API_URL=

# Separate Vite + backend dev, bila backend jalan langsung di port 5000
# VITE_API_URL=http://localhost:5000
```

Catatan:
- Untuk Docker full-stack, kosongkan `VITE_API_URL` agar frontend memakai proxy Nginx same-origin `/api`.
- Untuk development terpisah, isi `VITE_API_URL` sesuai backend yang aktif, misalnya `http://localhost:5000` atau `http://localhost:5001`.

Frontend dev default:
- Vite dev: `http://localhost:5173`
- Vite preview: `http://localhost:4173`

## 2. Docker Full-Stack

Mode ini paling praktis untuk uji stabilitas aplikasi secara end-to-end.

Jalankan:

```bash
docker compose up --build
```

Service:
- Frontend app: `http://localhost:8080`
- Backend API: `http://localhost:5001`
- Backend health: `http://localhost:5001/health`
- Backend readiness: `http://localhost:5001/readyz`
- Backend liveness: `http://localhost:5001/livez`
- phpMyAdmin: `http://localhost:8081`

Catatan:
- Frontend container memakai Nginx dengan SPA fallback
- Route `/api` dan `/uploads` diproxy ke backend
- Ini lebih stabil untuk uji refresh route, CORS, dan akses lintas device di jaringan lokal

## Demo Analytics Attendance

Untuk environment baru, folder init MySQL sekarang memuat:
- schema utama: [docker/mysql/init/01-ptijs-schema.sql](/c:/Users/RONALD/Downloads/ptijs2/docker/mysql/init/01-ptijs-schema.sql)
- demo seed attendance analytics: [docker/mysql/init/02-ptijs-demo-attendance-analytics.sql](/c:/Users/RONALD/Downloads/ptijs2/docker/mysql/init/02-ptijs-demo-attendance-analytics.sql)

Seed demo ini akan membuat:
- 1 akun admin dev
- 10 member demo
- beberapa attendance session closed
- attendance records campuran on-time dan late
- streak demo untuk top members table

Login demo:
- email: `admin@ptijs.local`
- password: `password123`

Catatan penting:
- file init MySQL hanya dijalankan saat volume database masih fresh
- kalau MySQL Anda sudah pernah jalan sebelumnya, seed demo tidak akan otomatis masuk

### Reset database agar seed demo masuk lagi

```bash
docker compose down -v
docker compose up --build
```

Atau pakai helper script dari root project:

```bash
npm run demo:reset-db
```

Atau untuk mode dev database saja:

```bash
docker compose down -v
docker compose up -d mysql phpmyadmin
```

Setelah itu:
1. login sebagai admin demo
2. buka `/dashboard/attendance/analytics`
3. coba quick filter `Last 30 Days` atau `This Month`

Hasil yang diharapkan:
- summary cards terisi
- trend chart tampil
- histogram arrival time tampil
- donut on-time vs late tampil
- top members table tidak kosong
- insights panel berisi kalimat otomatis

## Multi-Device Testing

Untuk Android / iPhone / PC lain di jaringan yang sama:

1. Cari IP laptop/PC Anda, misalnya `192.168.1.10`
2. Akses:
   - Dev Vite: `http://192.168.1.10:5173`
   - Docker app: `http://192.168.1.10:8080`

Catatan penting untuk iPhone Safari:
- kamera QR butuh `HTTPS` atau `localhost`
- HTTP biasa lewat IP LAN biasanya tetap bisa membuka halaman, tapi akses kamera kemungkinan ditolak browser

## Auth & Stability Notes

Perbaikan yang sudah diterapkan:
- JWT secret sekarang wajib konsisten
- Protected route admin/member sudah dijaga di frontend
- Unauthorized / forbidden sekarang punya handling global
- API URL sudah dirapikan untuk dev, LAN, dan production-style same-origin
- CORS backend sudah mendukung origin yang lebih realistis untuk local testing

## Smoke Test

Gunakan checklist ini setelah setup:

- [MANUAL_SMOKE_TEST_CHECKLIST.md](/c:/Users/RONALD/Downloads/ptijs2/MANUAL_SMOKE_TEST_CHECKLIST.md)

Untuk preflight otomatis sebelum deploy:

```bash
npm run preflight:deploy
```

Untuk cek apakah database lokal punya tabel/kolom inti yang dibutuhkan codebase:

```bash
npm run validate:schema:local
```

Command ini read-only dan hanya berjalan untuk target database lokal/testing. Jika target terlihat production atau non-lokal, script akan berhenti.

Catatan:
- public smoke flow selalu dijalankan
- admin smoke flow hanya dijalankan jika `SMOKE_ADMIN_EMAIL` dan `SMOKE_ADMIN_PASSWORD` tersedia
- contoh env production tersedia di [`.env.production.example`](/c:/Users/RONALD/Downloads/ptijs2/.env.production.example)
- contoh reverse proxy Nginx tersedia di [`deploy/nginx/ptijs.conf.example`](/c:/Users/RONALD/Downloads/ptijs2/deploy/nginx/ptijs.conf.example)

## Production Ops Notes

- Hanya aktifkan scheduler notifikasi pada satu instance dengan:
  `NOTIFICATION_SCHEDULER_ENABLED=true`
  `NOTIFICATION_SCHEDULER_LEADER=true`
- Untuk instance backend tambahan, pakai:
  `NOTIFICATION_SCHEDULER_LEADER=false`
- Health probe:
  `/health` atau `/readyz` memeriksa status API dan koneksi database
- Liveness probe:
  `/livez` hanya memeriksa proses Node masih hidup
- Access log backend bisa diaktifkan eksplisit dengan:
  `ACCESS_LOG_ENABLED=true`
  Log sekarang membawa `request_id`, method, path, status, durasi, dan IP agar incident tracing lebih mudah
- Frontend Nginx sekarang mengirim CSP dan cache policy:
  `index.html` no-store, asset build immutable
- Folder upload tidak boleh dibawa ke git; volume runtime tetap berasal dari:
  `backend/public/uploads`
  `backend/private`
- Export admin sekarang dibatasi untuk mencegah backup JSON besar membebani memory. Untuk dataset besar, gunakan backup MySQL di level infrastruktur.
- Backup/restore lokal tersedia via:
  `npm run backup:db`
  `npm run restore:db -- -InputPath .\backups\ptijs-YYYYMMDD-HHMMSS.sql`
- Preflight deploy otomatis tersedia via:
  `npm run preflight:deploy`

## Backup & Restore

- Panduan operasional: [BACKUP_RESTORE.md](/c:/Users/RONALD/Downloads/ptijs2/BACKUP_RESTORE.md)
- Checklist deploy final: [DEPLOYMENT_PREFLIGHT_CHECKLIST.md](/c:/Users/RONALD/Downloads/ptijs2/DEPLOYMENT_PREFLIGHT_CHECKLIST.md)
- Runbook produksi: [PRODUCTION_RUNBOOK.md](/c:/Users/RONALD/Downloads/ptijs2/PRODUCTION_RUNBOOK.md)

## Free Usage Safety

- Stack ini tetap bisa jalan 100% lokal memakai Docker + Node + MySQL tanpa layanan berbayar.
- Tidak ada dependency SaaS wajib atau service cloud berbayar tersembunyi di flow inti aplikasi.
- Untuk deploy free-tier, perhatian utama bukan biaya library, tetapi batas CPU/RAM/disk dan storage file upload.
- Jika deploy ke platform gratis yang tidur otomatis atau storage ephemeral, folder upload dan backup lokal tidak aman untuk produksi.

## File Penting

- Frontend router: [src/app/routes.ts](/c:/Users/RONALD/Downloads/ptijs2/src/app/routes.ts)
- API client: [src/services/api.ts](/c:/Users/RONALD/Downloads/ptijs2/src/services/api.ts)
- Backend app config: [backend/src/app.js](/c:/Users/RONALD/Downloads/ptijs2/backend/src/app.js)
- Backend auth controller: [backend/src/controllers/authController.js](/c:/Users/RONALD/Downloads/ptijs2/backend/src/controllers/authController.js)
- Docker compose: [docker-compose.yml](/c:/Users/RONALD/Downloads/ptijs2/docker-compose.yml)
- MySQL init schema: [docker/mysql/init/01-ptijs-schema.sql](/c:/Users/RONALD/Downloads/ptijs2/docker/mysql/init/01-ptijs-schema.sql)
