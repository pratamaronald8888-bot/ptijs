# Dhammapada Staging/Internal Runbook

Runbook ini dipakai untuk deploy modul Dhammapada ke environment staging/internal PTIJS. Dokumen ini bukan panduan deploy production live. Fokusnya adalah langkah operasional yang aman, konsisten, dan mudah diikuti.

Modul yang dicakup:
- schema Dhammapada
- Dhammapada posts
- interaction layer
- gamification minimum
- hardening migration

## 1. Tujuan dan Scope

Tujuan runbook ini:
- memastikan deploy modul Dhammapada ke staging/internal dilakukan dengan backup yang benar
- memastikan urutan migration tidak salah
- memastikan backend, frontend, dan database sehat setelah deploy
- memastikan ada langkah rollback yang jelas jika terjadi masalah

Runbook ini tidak mencakup:
- deploy production live
- penambahan fitur baru
- refactor besar

## 2. Pre-Deploy Checklist

Sebelum deploy, pastikan hal berikut:

### Project dan branch
- berada di repository PTIJS yang benar
- branch yang akan dideploy sudah disepakati tim
- working tree bersih atau perubahan lokal sudah dipahami

### Service dan container
- service yang relevan diketahui statusnya:
  - MySQL
  - backend
  - frontend
- untuk setup Docker local/internal, cek:
```powershell
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```

### Env dan config
- root `.env` tersedia dan berisi nilai yang benar
- backend membaca root `.env`, bukan `backend/.env`, sesuai implementasi [env.js](/c:/Users/RONALD/Downloads/ptijs2/backend/src/config/env.js)
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` sesuai target environment
- `FRONTEND_URL` dan `FRONTEND_URLS` sesuai origin frontend target
- `VITE_API_URL` atau `VITE_API_URL_BUILD` mengarah ke backend target

### Catatan penting env
- file [backend/.env](/c:/Users/RONALD/Downloads/ptijs2/backend/.env) masih memiliki placeholder `JWT_SECRET` lemah
- ini bukan file aktif utama pada setup saat ini jika root `.env` ada
- tetap disarankan untuk membersihkan atau menyamakan nilainya agar operator tidak salah pakai file env

### Migration files
- pastikan file migration berikut tersedia:
  - [09-ptijs-dhammapada-schema.sql](/c:/Users/RONALD/Downloads/ptijs2/docker/mysql/init/09-ptijs-dhammapada-schema.sql)
  - [10-ptijs-dhammapada-posts.sql](/c:/Users/RONALD/Downloads/ptijs2/docker/mysql/init/10-ptijs-dhammapada-posts.sql)
  - [11-ptijs-dhammapada-interactions.sql](/c:/Users/RONALD/Downloads/ptijs2/docker/mysql/init/11-ptijs-dhammapada-interactions.sql)
  - [12-ptijs-dhammapada-gamification.sql](/c:/Users/RONALD/Downloads/ptijs2/docker/mysql/init/12-ptijs-dhammapada-gamification.sql)
  - [13-ptijs-dhammapada-hardening.sql](/c:/Users/RONALD/Downloads/ptijs2/docker/mysql/init/13-ptijs-dhammapada-hardening.sql)

## 3. Backup Langkah Demi Langkah

Jangan lanjut deploy jika backup gagal.

### Opsi A: Docker MySQL
```powershell
New-Item -ItemType Directory -Force -Path .\backups | Out-Null
docker exec ptijs_mysql mysqldump -uroot -proot123 --single-transaction --routines --triggers ptijs > .\backups\backup_before_dhammapada.sql
```

### Opsi B: Host MySQL langsung
```powershell
New-Item -ItemType Directory -Force -Path .\backups | Out-Null
mysqldump -h 127.0.0.1 -P 3307 -uptijs_user -pptijs_pass --single-transaction --routines --triggers ptijs > .\backups\backup_before_dhammapada.sql
```

### Lokasi file backup
- `.\backups\backup_before_dhammapada.sql`

### Verifikasi backup
Pastikan file tidak kosong:
```powershell
Get-Item .\backups\backup_before_dhammapada.sql | Select-Object Name,Length,LastWriteTime
```

Lihat beberapa baris awal:
```powershell
Get-Content .\backups\backup_before_dhammapada.sql -TotalCount 20
```

Indikator minimum backup terlihat sehat:
- file ada
- ukuran file lebih dari `0`
- isi awal terlihat seperti dump SQL valid

Jika backup gagal, hentikan proses deploy.

## 4. Migration Order Final

Urutan final modul Dhammapada:

1. `09-ptijs-dhammapada-schema.sql`
   - membuat chapter dan verse Dhammapada
2. `10-ptijs-dhammapada-posts.sql`
   - membuat tabel post Dhammapada untuk daily/admin
3. `11-ptijs-dhammapada-interactions.sql`
   - membuat comment dan reflection
4. `12-ptijs-dhammapada-gamification.sql`
   - membuat activity, stats, badges, user_badges
5. `13-ptijs-dhammapada-hardening.sql`
   - memastikan kolom `icon` di badge ada pada environment lama dan mengisi icon default

### Apply flow
Untuk environment baru berbasis bootstrap dari folder `docker/mysql/init`, file akan terbaca sesuai urutan nama.

Untuk environment existing, apply migration satu per satu sesuai urutan di atas. Jangan melompat langsung ke migration akhir.

Contoh apply manual ke DB target:
```powershell
Get-Content .\docker\mysql\init\09-ptijs-dhammapada-schema.sql | docker exec -i ptijs_mysql mysql -uroot -proot123 ptijs
Get-Content .\docker\mysql\init\10-ptijs-dhammapada-posts.sql | docker exec -i ptijs_mysql mysql -uroot -proot123 ptijs
Get-Content .\docker\mysql\init\11-ptijs-dhammapada-interactions.sql | docker exec -i ptijs_mysql mysql -uroot -proot123 ptijs
Get-Content .\docker\mysql\init\12-ptijs-dhammapada-gamification.sql | docker exec -i ptijs_mysql mysql -uroot -proot123 ptijs
Get-Content .\docker\mysql\init\13-ptijs-dhammapada-hardening.sql | docker exec -i ptijs_mysql mysql -uroot -proot123 ptijs
```

Jika target environment bukan Docker, gunakan client MySQL sesuai host/port target.

## 5. Deploy / Restart Service

Build dan restart service yang relevan:
```powershell
docker compose up -d --build backend
docker compose up -d --build frontend
```

Jika perlu memastikan semua service inti aktif:
```powershell
docker compose up -d mysql backend frontend
```

### Cek service sehat
```powershell
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/health
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/dhammapada
```

Expected result minimum:
- mysql `healthy`
- backend `healthy`
- frontend `up`
- `/api/health` mengembalikan `success: true`

## 6. Smoke Test Pasca Deploy

Jalankan smoke test minimum berikut.

### Health dan route public
```powershell
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/health
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/dhammapada/chapters
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/dhammapada/chapters/23/verses
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/dhammapada/verses/320
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/dhammapada/daily
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/dhammapada
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/dhammapada/daily
```

Expected result:
- chapter list tampil
- chapter 23 = `NAGA VAGGA - Gajah`
- verse 320 terbaca
- daily endpoint sukses

### Admin create + schedule
Langkah minimum:
1. login admin
2. ambil library
3. create draft post
4. update post bila perlu
5. schedule post
6. cek `GET /api/dhammapada/daily`

Expected result:
- create `201`
- update `200`
- schedule `200`
- `daily.source = scheduled_post`

### Member interaction
Langkah minimum:
1. login member
2. buka daily sebagai member login
3. kirim comment
4. kirim reflection

Expected result:
- read tercatat
- comment sukses
- reflection sukses

### Moderation
Langkah minimum:
1. admin ambil daftar comment/reflection untuk post terkait
2. hide salah satu item
3. cek endpoint public tidak lagi menampilkan item itu

Expected result:
- moderation `200`
- item hidden hilang dari endpoint public

### Gamification
Langkah minimum:
1. panggil `GET /api/dhammapada/me/gamification`
2. verifikasi counter dan badge
3. buka daily dua kali di hari yang sama
4. pastikan read tidak double count

Expected result:
- response sukses
- streak/counter terisi
- badge awal muncul untuk aksi pertama yang relevan
- buka daily dua kali tidak menggandakan perhitungan read harian

## 7. Rollback Plan

Rollback dilakukan jika:
- migration gagal dan meninggalkan state tidak konsisten
- backend sehat tetapi endpoint inti Dhammapada gagal
- smoke test minimum gagal pada flow penting
- ada error data yang berisiko mempengaruhi modul lain

Jangan improvisasi saat rollback. Gunakan langkah yang sama setiap kali.

### Langkah rollback
1. hentikan backend/frontend target jika perlu
2. pastikan file backup tersedia
3. restore database dari backup
4. start ulang backend/frontend
5. jalankan smoke test minimum

### Contoh rollback local/docker
```powershell
docker stop ptijs_backend
docker stop ptijs_frontend
Get-Content .\backups\backup_before_dhammapada.sql | docker exec -i ptijs_mysql mysql -uroot -proot123 ptijs
docker start ptijs_backend
docker start ptijs_frontend
```

### Smoke test minimum setelah rollback
```powershell
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/health
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/dhammapada/daily
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/dhammapada
```

Jika rollback belum memulihkan health minimum, jangan lanjut deploy ulang sebelum root cause jelas.

## 8. Known Limitations / Notes

Hal yang masih perlu diperhatikan:
- [backend/.env](/c:/Users/RONALD/Downloads/ptijs2/backend/.env) masih punya placeholder weak secret. Ini sebaiknya dibersihkan agar tidak membingungkan operator.
- `activity_type` sengaja dipertahankan lowercase `read/comment/reflection` untuk compatibility dengan data dan service yang sudah lolos smoke test.
- environment lama perlu menjalankan migration `13` agar `dhammapada_badges.icon` konsisten.

Ketiga hal di atas bukan blocker untuk staging/internal selama:
- root `.env` benar
- migration dijalankan berurutan
- smoke test minimum lolos

## 9. Final Readiness Decision

Modul Dhammapada siap untuk internal/pilot deploy.

Syarat tetap:
- backup database harus berhasil
- migration order 09 sampai 13 harus benar
- smoke test minimum harus dijalankan setelah deploy
- rollback plan harus siap sebelum mulai deploy

## 10. Referensi Dokumen

Checklist singkat yang melengkapi runbook ini ada di:
- [README_DHAMMAPADA_DEPLOY_CHECKLIST.md](/c:/Users/RONALD/Downloads/ptijs2/README_DHAMMAPADA_DEPLOY_CHECKLIST.md)
