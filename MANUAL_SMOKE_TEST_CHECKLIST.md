# PTIJS Manual Smoke Test Checklist

Tujuan checklist ini adalah memastikan auth, protected route, attendance, QR scan, event flow, dan akses lintas device bekerja stabil setelah perubahan config/auth.

## 1. Persiapan

1. Jalankan MySQL dan phpMyAdmin:
   `docker compose up -d`
2. Jalankan backend:
   `cd backend`
   `npm run dev`
3. Jalankan frontend:
   `npm run dev`
4. Pastikan env sudah sesuai:
   - `backend/.env`
   - root `.env` bila memakai `VITE_API_URL`

### Opsi stack penuh via Docker

1. Jalankan:
   `docker compose up --build`
2. Buka frontend di:
   `http://localhost:8080`
3. Buka backend healthcheck di:
   `http://localhost:5001/health`
4. Buka phpMyAdmin di:
   `http://localhost:8081`

Catatan:
- Untuk akses dari device lain di jaringan, ganti `localhost` dengan IP laptop/PC.
- Karena compose frontend memakai Nginx proxy ke backend, browser akan mengakses app sebagai single-origin dan ini lebih stabil untuk testing route refresh dan CORS.
- Jika ingin melihat demo analytics attendance yang sudah terisi, reset volume MySQL dulu:
  `docker compose down -v`
  `docker compose up --build`
- Seed demo admin:
  `admin@ptijs.local / password123`

### Smoke Runtime Otomatis

Setelah stack Docker sehat, jalankan:
`npm run smoke:runtime`

Script ini akan mengecek:
- backend `/health`
- backend `/api/health`
- frontend proxy `/api/health`
- registrasi publik tidak bisa self-assign `admin` atau `is_donor`
- login berhasil
- member kena `403` saat akses profil user lain
- frontend proxy `/api/announcements` tetap hidup
- login admin demo berhasil
- admin protected route `/api/users` bisa diakses
- admin bisa `start` lalu `close` attendance session tanpa crash

Catatan:
- Runtime smoke memakai `SMOKE_ADMIN_EMAIL` dan `SMOKE_ADMIN_PASSWORD` bila tersedia.
- Jika env admin tidak disediakan, public flow tetap wajib `PASS` dan admin flow akan tampil sebagai `SKIP`.

## 2. Auth Dasar

1. Buka `http://localhost:5173`.
2. Akses `/dashboard` tanpa login.
   Hasil yang diharapkan: diarahkan ke `/login`.
3. Akses `/member` tanpa login.
   Hasil yang diharapkan: diarahkan ke `/login`.
4. Login dengan akun `member`.
   Hasil yang diharapkan: masuk ke `/member`.
5. Setelah login sebagai `member`, buka `/dashboard`.
   Hasil yang diharapkan: tidak boleh masuk ke admin page, harus kembali ke halaman member.
6. Logout.
   Hasil yang diharapkan: token dan user hilang, akses protected route kembali dilempar ke login.
7. Login dengan akun `admin`.
   Hasil yang diharapkan: masuk ke `/dashboard`.
8. Setelah login sebagai `admin`, buka `/member`.
   Hasil yang diharapkan: tidak boleh memakai member area bila role tidak sesuai.

## 3. Token / Session

1. Login normal.
2. Pastikan `auth_token` tidak tersimpan permanen di `localStorage`.
   Hasil yang diharapkan: token aktif berada di `sessionStorage`, sedangkan `localStorage` hanya boleh berisi marker sinkronisasi non-sensitif.
3. Refresh halaman protected route.
   Hasil yang diharapkan: user diarahkan ke login.
4. Ganti token di `sessionStorage` dengan string acak.
5. Refresh halaman protected route.
   Hasil yang diharapkan: user diarahkan ke login.

## 4. Attendance Session

1. Login sebagai admin.
2. Buka halaman attendance admin.
3. Start session baru.
   Hasil yang diharapkan: sesi aktif muncul, QR tampil, live log kosong.
4. Record manual attendance untuk satu member.
   Hasil yang diharapkan: member masuk ke live attendance log.
5. Hapus satu attendance log.
   Hasil yang diharapkan: log hilang dan member bisa check-in ulang.
6. Close session.
   Hasil yang diharapkan: sesi aktif hilang dan tidak ada crash.

## 5. QR Scan

1. Login sebagai admin, buat attendance session aktif.
2. Login sebagai member di device lain atau browser lain.
3. Buka halaman scan QR.
4. Coba scan QR valid.
   Hasil yang diharapkan: attendance tercatat sukses.
5. Coba scan ulang QR yang sama setelah sudah tercatat.
   Hasil yang diharapkan: muncul pesan duplicate / already checked in.

## 6. Attendance Analytics

1. Login sebagai admin.
2. Buka `/dashboard/attendance/analytics`.
   Hasil yang diharapkan: halaman analytics termuat tanpa unauthorized error.
3. Cek summary cards.
   Hasil yang diharapkan: total attendance, unique attendees, avg/session, on-time rate, dan avg arrival time tampil.
4. Ubah quick filter ke:
   - `Today`
   - `Last 7 Days`
   - `Last 30 Days`
   - `This Month`
   Hasil yang diharapkan: semua angka dan chart ikut berubah.
5. Ubah `group by` ke `day`, `week`, lalu `month`.
   Hasil yang diharapkan: trend chart berubah grouping tanpa crash.
6. Pilih satu `session` spesifik.
   Hasil yang diharapkan: data menyempit ke sesi itu saja.
7. Cek chart distribusi jam datang.
   Hasil yang diharapkan: bucket 30 menit tampil rapi.
8. Cek donut `On-Time vs Late`.
   Hasil yang diharapkan: jumlah on-time dan late sesuai data filter aktif.
9. Cek tabel `Top Consistent Members`.
   Hasil yang diharapkan: minimal kolom nama, total hadir, current streak, longest streak, avg arrival tampil.
10. Cek panel insight.
    Hasil yang diharapkan: ada kalimat otomatis tentang pola jam datang, tren, atau sesi terpadat.

### Smoke Test Cepat 5-10 Menit

1. Login sebagai admin demo:
   `admin@ptijs.local / password123`
2. Buka `/dashboard/attendance/analytics`.
   Hasil yang diharapkan: halaman termuat, tidak ada unauthorized error, summary cards tampil.
3. Klik quick filter `30 Hari Terakhir`.
   Hasil yang diharapkan: trend chart, histogram, donut, dan tabel terisi.
4. Ganti `Kelompokkan` ke `Minggu`, lalu ke `Bulan`.
   Hasil yang diharapkan: trend chart berubah tanpa crash atau angka `NaN`.
5. Pilih satu sesi dari dropdown `Sesi`.
   Hasil yang diharapkan: data menyempit ke sesi terpilih, context panel ikut berubah.
6. Cek donut `Tepat Waktu vs Terlambat`.
   Hasil yang diharapkan: label berbahasa Indonesia dan totalnya konsisten dengan filter aktif.
7. Cek `Member Paling Konsisten`.
   Hasil yang diharapkan: ranking tampil, tidak kosong kalau seed demo aktif.
8. Cek panel `Insight`.
   Hasil yang diharapkan: minimal ada 2-4 kalimat insight otomatis.
9. Kembali ke halaman `/dashboard/attendance`.
   Hasil yang diharapkan: navigasi balik normal dan menu sidebar tetap aktif di item yang benar.

## 7. Mobile Camera Compatibility

### Android Chrome

1. Buka frontend dari device Android.
2. Login member.
3. Buka halaman scan QR.
4. Izinkan permission kamera.
   Hasil yang diharapkan: preview kamera muncul dan QR bisa discan.

### iPhone Safari

1. Buka frontend lewat `HTTPS` atau `localhost`.
2. Login member.
3. Buka halaman scan QR.
4. Izinkan permission kamera.
   Hasil yang diharapkan: preview kamera muncul.

Catatan penting:
- iPhone Safari tidak akan mengizinkan kamera untuk origin HTTP biasa di jaringan lokal.
- Kalau dibuka dari `http://192.168.x.x:5173`, halaman bisa terbuka tetapi kamera kemungkinan ditolak browser.
- Hal yang sama juga berlaku untuk `http://192.168.x.x:8080` dari Docker compose.

## 8. Event Flow

1. Buka public `/events`.
   Hasil yang diharapkan: event published tampil.
2. Login member dan buka event member page.
   Hasil yang diharapkan: page termuat tanpa unauthorized error.
3. Login admin dan buka event management.
   Hasil yang diharapkan: page termuat dan data bisa diambil.

## 9. Multi-Device / LAN Testing

1. Cari IP laptop/PC, misalnya `192.168.1.10`.
2. Set frontend agar bisa diakses dari LAN:
   `http://192.168.1.10:5173`
3. Set `VITE_API_URL=http://192.168.1.10:5000` bila frontend dan backend tidak di-reverse-proxy dalam satu origin.
4. Tambahkan origin frontend ke:
   - `FRONTEND_URL`
   - `FRONTEND_URLS`
5. Uji dari:
   - browser PC lain
   - Android browser
   - iPhone browser

Hasil yang diharapkan:
- public pages bisa dibuka
- login bekerja
- request API tidak tertolak CORS
- protected route tetap aman

## 10. SPA Refresh Test

1. Buka langsung `/member/attendance`.
2. Refresh browser.
3. Buka langsung `/dashboard/users`.
4. Refresh browser.

Hasil yang diharapkan:
- pada dev Vite harus tetap aman
- pada production/staging harus aman kalau web server punya SPA fallback ke `index.html`

## 11. Known Limits

- QR scan di iPhone Safari butuh `HTTPS` atau `localhost`.
- Tanpa test suite otomatis, checklist ini tetap perlu dijalankan manual sebelum release.
