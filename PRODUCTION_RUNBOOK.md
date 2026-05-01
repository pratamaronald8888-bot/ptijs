# Production Runbook

Runbook ini dipakai untuk deploy, verifikasi cepat setelah deploy, rollback, dan penanganan incident dasar pada PTIJS.

## 1. Sebelum Deploy

1. Pastikan env target sudah benar:
   - `JWT_SECRET`
   - `API_URL`
   - `FRONTEND_URL`
   - `FRONTEND_URLS`
   - `TRUST_PROXY`
   - `NOTIFICATION_SCHEDULER_ENABLED`
   - `NOTIFICATION_SCHEDULER_LEADER`
   - `ACCESS_LOG_ENABLED`
2. Jalankan:
   ```powershell
   npm run preflight:deploy
   ```
3. Jika memakai kredensial admin untuk smoke penuh, set:
   - `SMOKE_ADMIN_EMAIL`
   - `SMOKE_ADMIN_PASSWORD`
4. Buat backup database terbaru:
   ```powershell
   npm run backup:db
   ```

## 2. Deploy

Contoh untuk stack Docker lokal / production-like:

```powershell
docker compose up -d --build backend
docker compose up -d --build frontend
```

Untuk multi-instance backend:
- hanya satu instance yang boleh punya:
  `NOTIFICATION_SCHEDULER_ENABLED=true`
  `NOTIFICATION_SCHEDULER_LEADER=true`
- instance lain harus memakai:
  `NOTIFICATION_SCHEDULER_LEADER=false`

## 3. Post-Deploy Verification 10 Menit

1. Cek probes:
   - `GET /health`
   - `GET /readyz`
   - `GET /livez`
2. Pastikan:
   - `/health` dan `/readyz` mengembalikan `200`
   - `services.database=up`
3. Jalankan:
   ```powershell
   npm run preflight:deploy
   ```
4. Verifikasi frontend:
   - login page terbuka
   - public announcements termuat
   - protected route tetap fail-closed saat belum login
5. Jika ada admin credential target, cek:
   - login admin berhasil
   - `/api/users` bisa diakses
   - admin bisa start/close attendance session

## 4. Triage Incident Cepat

Jika user melaporkan aplikasi gagal:

1. Cek `/livez`
   - jika gagal, proses/container kemungkinan mati
2. Cek `/health` atau `/readyz`
   - jika `503`, lihat `services.database`
3. Cek access log backend:
   - cari `request_id`
   - lihat `status`, `path`, `duration_ms`, dan IP
4. Cek container:
   ```powershell
   docker ps --format "table {{.Names}}\t{{.Status}}"
   ```
5. Jika masalah auth:
   - pastikan origin di `FRONTEND_URLS` benar
   - pastikan token tidak expired
   - pastikan route admin tetap `403` untuk non-admin

## 5. Rollback

Pakai rollback jika deploy baru menyebabkan:
- `/health` atau `/readyz` gagal
- login/regression kritikal
- smoke flow gagal setelah deploy

Langkah rollback minimum:

1. Hentikan traffic perubahan jika perlu.
2. Kembalikan image / revision terakhir yang sehat.
3. Restart service backend/frontend ke revision sebelumnya.
4. Jalankan ulang:
   ```powershell
   npm run preflight:deploy
   ```
5. Jika masalah berasal dari migration/data, lanjut ke restore database.

## 6. Restore Database

Restore hanya dilakukan jika data benar-benar rusak atau migration rollback tidak cukup.

1. Aktifkan maintenance window / hentikan write traffic.
2. Jalankan:
   ```powershell
   npm run restore:db -- -InputPath .\backups\ptijs-YYYYMMDD-HHMMSS.sql
   ```
3. Verifikasi:
   - `/health` kembali `200`
   - login berhasil
   - flow utama tidak crash

Catatan:
- backup SQL tidak termasuk upload runtime
- jika upload penting dipakai di production, restore folder berikut terpisah:
  - `backend/public/uploads`
  - `backend/private`

## 7. Kapan Harus Eskalasi

Eskalasi ke owner/operator jika:
- `/livez` gagal terus setelah restart container
- `/health` tetap `503` karena database down
- restore database gagal
- ada indikasi data attendance, streak, atau life point tidak konsisten
- ada dugaan kebocoran auth atau akses admin yang tidak semestinya
