# Deployment Preflight Checklist

Checklist ini dipakai sebelum PTIJS dinaikkan ke environment yang dianggap production-like atau production.

## Env & Secrets

- `JWT_SECRET` sudah panjang, acak, dan bukan placeholder
- `FRONTEND_URL` dan `FRONTEND_URLS` sesuai origin final
- `API_URL` benar untuk QR payload di production
- `TRUST_PROXY` sesuai topologi reverse proxy
- `NOTIFICATION_SCHEDULER_ENABLED` dan `NOTIFICATION_SCHEDULER_LEADER` hanya aktif pada satu instance
- `ACCESS_LOG_ENABLED=true` jika environment butuh incident tracing

## Database

- Migration MySQL init terbaru sudah diterapkan
- Tidak ada runtime DDL yang tersisa di jalur request
- Backup database terakhir sudah diuji bisa dibuat
- Jika ada upload produksi, backup folder upload juga sudah disiapkan

## App Readiness

- `npm.cmd test` backend lulus
- `npm.cmd run build` frontend sukses
- `npm run preflight:deploy` lulus terhadap environment target
- `npm run smoke:runtime` lulus terhadap environment target
- `/health` dan `/readyz` mengembalikan `200`
- `/livez` mengembalikan `200`

## Security

- CSP aktif di backend dan frontend Nginx
- Upload folders tidak ikut version control
- Tidak ada token auth aktif yang masih disimpan persisten di `localStorage`
- Admin route diuji tetap fail-closed untuk user non-admin

## Ops

- Log backend bisa dilacak lewat `request_id`
- Export admin tidak dipakai sebagai strategi backup utama
- Platform deploy tidak memakai storage ephemeral untuk upload penting
- Rollback plan dan maintenance contact sudah jelas
