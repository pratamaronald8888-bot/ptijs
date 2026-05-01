# Dhammapada Deploy Checklist

Dokumen ini khusus untuk readiness operasional modul Dhammapada di PTIJS. Fokusnya adalah safety, urutan migration, verifikasi cepat, dan rollback. Dokumen ini tidak menjalankan deploy ke production.

Untuk langkah staging/internal yang lebih detail dan operasional, gunakan juga:
- [README_DHAMMAPADA_STAGING_RUNBOOK.md](/c:/Users/RONALD/Downloads/ptijs2/README_DHAMMAPADA_STAGING_RUNBOOK.md)

## 1. Backup Database

### Docker local/testing
```powershell
New-Item -ItemType Directory -Force -Path .\backups | Out-Null
docker exec ptijs_mysql mysqldump -uroot -p${env:MYSQL_ROOT_PASSWORD} --single-transaction --routines --triggers ptijs > .\backups\backup_before_dhammapada.sql
```

Jika environment tidak punya `MYSQL_ROOT_PASSWORD` di shell, gunakan password eksplisit local:
```powershell
New-Item -ItemType Directory -Force -Path .\backups | Out-Null
docker exec ptijs_mysql mysqldump -uroot -proot123 --single-transaction --routines --triggers ptijs > .\backups\backup_before_dhammapada.sql
```

### Host MySQL langsung
```powershell
New-Item -ItemType Directory -Force -Path .\backups | Out-Null
mysqldump -h 127.0.0.1 -P 3307 -uptijs_user -pptijs_pass --single-transaction --routines --triggers ptijs > .\backups\backup_before_dhammapada.sql
```

## 2. Migration Order

Urutan final modul Dhammapada:

1. `09-ptijs-dhammapada-schema.sql`
2. `10-ptijs-dhammapada-posts.sql`
3. `11-ptijs-dhammapada-interactions.sql`
4. `12-ptijs-dhammapada-gamification.sql`
5. `13-ptijs-dhammapada-hardening.sql`

Catatan:
- `10-ptijs-dhammapada-posts.sql` wajib ada di antara schema dasar dan interactions.
- `13-ptijs-dhammapada-hardening.sql` aman untuk environment lama yang belum punya kolom `icon`.
- `activity_type` dipertahankan dalam bentuk lowercase: `read`, `comment`, `reflection`. Ini keputusan eksplisit untuk backward compatibility dengan data dan service yang sudah lolos smoke test.

## 3. Env / Config Checklist

### Backend
- Root `.env` harus tersedia dan valid.
- `DB_HOST=mysql` dan `DB_PORT=3306` untuk container backend.
- Saat jalan dari host lokal, resolver backend otomatis fallback ke `127.0.0.1:3307`.
- `JWT_SECRET` wajib kuat dan tidak placeholder.
- `FRONTEND_URL` dan `FRONTEND_URLS` harus mengarah ke origin frontend yang benar.

### Frontend
- `VITE_API_URL` harus mengarah ke backend yang aktif.
- Untuk local stack saat ini: `http://localhost:5001`

### Temuan local saat ini
- Root `.env` sudah dipakai dengan benar.
- `backend/.env` masih menyimpan placeholder `JWT_SECRET` lemah, walau tidak dipakai selama root `.env` ada. Sebaiknya tetap dibersihkan agar tidak membingungkan operator.

## 4. Post-Deploy Smoke Test

### Health
```powershell
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/health
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/dhammapada
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/dhammapada/daily
```

### Public Dhammapada
```powershell
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/dhammapada
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080/dhammapada/daily
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/dhammapada/chapters
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/dhammapada/chapters/23/verses
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:5001/api/dhammapada/verses/320
```

### Admin create + schedule
1. Login admin via `POST /api/auth/login`
2. Ambil library `GET /api/admin/dhammapada/library`
3. Create draft `POST /api/admin/dhammapada/posts`
4. Update `PUT /api/admin/dhammapada/posts/:id`
5. Schedule `POST /api/admin/dhammapada/schedule`
6. Verifikasi `GET /api/dhammapada/daily` mengembalikan `source = scheduled_post`

### Member interaction + gamification
1. Login member
2. `POST /api/dhammapada/posts/:postId/read`
3. `POST /api/dhammapada/posts/:postId/comments`
4. `POST /api/dhammapada/posts/:postId/reflections`
5. `GET /api/dhammapada/me/gamification`

### Moderation
1. Admin `GET /api/admin/dhammapada/comments?post_id=:id`
2. Admin `PUT /api/admin/dhammapada/comments/:id/moderation`
3. Admin `GET /api/admin/dhammapada/reflections?post_id=:id`
4. Admin `PUT /api/admin/dhammapada/reflections/:id/moderation`
5. Verifikasi endpoint public tidak lagi menampilkan item yang di-hide

## 5. DB Validation Queries

```sql
SELECT COUNT(*) AS total_verses
FROM dhammapada_verses
WHERE deleted_at IS NULL;

SELECT activity_type, COUNT(*) AS total
FROM dhammapada_user_activity
GROUP BY activity_type
ORDER BY activity_type ASC;

SELECT b.code, COUNT(*) AS total
FROM dhammapada_user_badges ub
INNER JOIN dhammapada_badges b ON b.id = ub.badge_id
GROUP BY b.code
ORDER BY b.code ASC;
```

## 6. Rollback Plan

Jika deploy modul Dhammapada bermasalah:

1. Stop traffic atau hentikan service backend/frontend target.
2. Pastikan backup `backup_before_dhammapada.sql` tersedia.
3. Restore database.
4. Start ulang database jika perlu.
5. Start ulang backend/frontend.
6. Jalankan smoke test minimum.

### Contoh rollback database local/docker
```powershell
docker stop ptijs_backend
docker stop ptijs_frontend
Get-Content .\backups\backup_before_dhammapada.sql | docker exec -i ptijs_mysql mysql -uroot -proot123 ptijs
docker start ptijs_backend
docker start ptijs_frontend
```

Jika restore besar dilakukan di environment non-local, lebih aman start database dahulu, restore, lalu start application setelah restore selesai.

## 7. Go / No-Go

Go untuk internal/pilot deploy jika:
- backup sudah diambil
- migration 09 sampai 13 diterapkan berurutan
- smoke test public, admin, moderation, gamification lolos
- count `dhammapada_verses` tetap `423`

No-go jika:
- backup gagal
- migration order tidak lengkap
- `JWT_SECRET` target environment masih placeholder/lemah
- `GET /api/dhammapada/daily` atau `GET /api/dhammapada/me/gamification` gagal
