# PTIJS Database Bootstrap Notes

Dokumen ini dibuat berdasarkan kode backend yang sekarang ada di folder `backend/src/controllers`, jadi fokusnya adalah:

- schema yang benar-benar dipakai app saat ini
- hal minimum yang harus ada supaya backend tidak gampang error
- prompt siap pakai untuk GPT lain agar generate SQL MySQL

## 1. Yang wajib kamu lakukan dulu

1. Buat database baru dengan nama `ptijs`
2. Ganti `backend/.env`:

```env
DB_NAME=ptijs
```

3. Buat tabel inti yang dipakai backend
4. Insert minimal 1 akun admin
5. Jalankan backend dan tes login dulu

## 2. Tabel yang wajib ada sebelum backend dipakai

Ini tabel paling penting. Kalau salah satu belum ada, beberapa endpoint bisa langsung error.

- `users`
- `member_profiles`
- `attendance_sessions`
- `attendance_records`
- `sadhu_streaks`
- `service_points`
- `service_point_records`
- `donations`
- `gallery`

## 3. Tabel yang bisa dibuat otomatis oleh backend

Backend sudah punya `CREATE TABLE IF NOT EXISTS` untuk tabel di bawah ini:

- `events`
- `event_registrations`
- `announcements`
- `service_point_requests`

Tetap boleh kamu bikin manual, tapi tidak wajib di awal.

## 4. Catatan schema penting dari kode asli

Ini penting karena ada sedikit beda antara dokumentasi dan controller.

### `users`

Harus punya minimal kolom ini:

- `id`
- `email`
- `username`
- `password`
- `full_name`
- `phone`
- `role`
- `status`
- `last_login_at`
- `created_at`
- `updated_at`

Catatan:

- Login controller selalu `SELECT username`, jadi kolom `username` harus ada walaupun nullable.
- `role` minimal support: `admin`, `member`
- `status` minimal support: `active`, `inactive`, `suspended`

### `member_profiles`

Harus punya minimal:

- `id`
- `user_id`
- `member_code` atau `member_id`
- `join_date` atau `joined_date`
- `full_name`
- `phone`
- `date_of_birth`
- `photo_url`
- `status`
- `created_at`
- `updated_at`

Catatan:

- Register controller insert ke `member_code`, jadi paling aman pakai `member_code`
- App bisa fallback ke `member_id`, tapi `member_code` lebih sesuai kode sekarang
- `photo_url` dipakai untuk upload foto profile

### `attendance_sessions`

Harus punya minimal:

- `id`
- `session_date`
- `activity_type` atau `session_type`
- `qr_code` atau `session_code`
- `created_by` atau `admin_id`
- `status`
- `notes`
- `cutoff_time`
- `qr_expires_at`
- `created_at`
- `updated_at`

Paling aman pakai:

- `activity_type`
- `qr_code`
- `created_by`

### `attendance_records`

Harus punya minimal:

- `id`
- `member_id`
- `attendance_session_id` atau `session_id`
- `check_in_time` atau `recorded_at`
- `method` atau `check_in_method`
- `status` atau `attendance_type`
- `recorded_by`
- `created_at`

Paling aman pakai:

- `attendance_session_id`
- `check_in_time`
- `method`
- `status`

Tambahkan unique key:

- `(member_id, attendance_session_id)`

### `sadhu_streaks`

Harus punya minimal:

- `id`
- `member_id` atau `user_id`
- `current_streak_count` atau `current_streak`
- `longest_streak_count` atau `longest_streak`
- `last_attendance_date`
- `created_at`
- `updated_at`

Paling aman pakai:

- `member_id`
- `current_streak_count`
- `longest_streak_count`

### `service_points`

Harus punya minimal:

- `id`
- `member_id` atau `user_id`
- `points_earned` atau `total_earned`
- `points_claimed` atau `total_spent`
- `total_points` atau `balance`
- `last_activity_date`
- `created_at`
- `updated_at`

Paling aman pakai:

- `member_id`
- `points_earned`
- `points_claimed`
- `total_points`

### `service_point_records`

Harus punya minimal:

- `id`
- `member_id` atau `user_id`
- `points`
- `activity_date` atau `created_at`
- `type`
- `reason` atau `description`
- `awarded_by`
- `award_session_id`
- `created_at`

Paling aman pakai:

- `member_id`
- `points`
- `activity_date`
- `type`
- `reason`
- `awarded_by`
- `award_session_id`

### `donations`

Harus punya minimal:

- `id`
- `user_id`
- `amount`
- `notes`
- `donation_date`
- `created_at`

Catatan:

- Controller sekarang pakai `user_id`, bukan `member_id`
- Kalau pakai schema dokumentasi lama yang hanya punya `member_id`, endpoint donation akan error

### `gallery`

Harus punya minimal:

- `id`
- `file_url`
- `title`
- `description`
- `file_type`
- `category`
- `file_size`
- `mime_type`
- `status`
- `uploaded_by`
- `created_at`
- `updated_at`
- `deleted_at`

Catatan:

- Backend bisa auto tambah `post_key` dan `display_order` kalau dua kolom itu belum ada
- Tapi kalau mau aman dari awal, sekalian bikin juga:
  - `post_key`
  - `display_order`

## 5. Seed minimum yang wajib ada

Minimal harus ada 1 admin supaya kamu bisa login dashboard dan bikin data lain dari UI/API.

Data minimum:

- email admin
- password hash bcrypt
- full_name
- role = `admin`
- status = `active`

Kalau mau langsung aman, tambahkan juga 1 member contoh:

- record di `users`
- record pasangan di `member_profiles`

## 6. Urutan bikin yang aman

Urutan aman untuk foreign key:

1. `users`
2. `member_profiles`
3. `attendance_sessions`
4. `attendance_records`
5. `sadhu_streaks`
6. `service_points`
7. `service_point_records`
8. `donations`
9. `gallery`

Setelah itu baru opsional:

10. `events`
11. `event_registrations`
12. `announcements`
13. `service_point_requests`

## 7. Prompt siap pakai untuk GPT lain

Pakai prompt ini kalau kamu mau GPT lain generate file SQL:

```text
Saya punya project Node.js Express + MySQL. Tolong buatkan file SQL MySQL 8 untuk database bernama `ptijs`.

Tujuan:
- schema harus kompatibel dengan backend yang sudah ada
- fokus pada tabel minimum agar aplikasi tidak error saat dijalankan
- gunakan ENGINE=InnoDB dan utf8mb4
- buat foreign key yang aman
- tambahkan index dasar
- sertakan 1 seed admin

Tabel wajib:
- users
- member_profiles
- attendance_sessions
- attendance_records
- sadhu_streaks
- service_points
- service_point_records
- donations
- gallery

Tabel opsional:
- events
- event_registrations
- announcements
- service_point_requests

Requirement kolom penting:

users:
- id bigint unsigned pk auto_increment
- email varchar unique not null
- username varchar unique null
- password varchar not null
- full_name varchar not null
- phone varchar null
- role enum('admin','member','leader','volunteer','committee','donor') not null default 'member'
- status enum('active','inactive','suspended') not null default 'active'
- last_login_at datetime null
- created_at datetime not null default current_timestamp
- updated_at datetime not null default current_timestamp on update current_timestamp

member_profiles:
- id bigint unsigned pk auto_increment
- user_id bigint unsigned unique not null fk users.id
- member_code varchar unique not null
- full_name varchar not null
- phone varchar null
- date_of_birth date null
- photo_url varchar null
- status enum('active','inactive') default 'active'
- join_date date not null
- created_at datetime not null default current_timestamp
- updated_at datetime not null default current_timestamp on update current_timestamp

attendance_sessions:
- id bigint unsigned pk auto_increment
- session_date date not null
- activity_type varchar or enum not null
- title varchar null
- notes text null
- qr_code varchar unique null
- cutoff_time time null
- qr_expires_at datetime null
- status enum('active','closed') default 'active'
- created_by bigint unsigned not null fk users.id
- created_at datetime not null default current_timestamp
- updated_at datetime not null default current_timestamp on update current_timestamp

attendance_records:
- id bigint unsigned pk auto_increment
- member_id bigint unsigned not null fk member_profiles.id
- attendance_session_id bigint unsigned not null fk attendance_sessions.id
- check_in_time datetime not null
- method enum('qr','manual') default 'qr'
- status enum('present','late','on_time') default 'present'
- recorded_by bigint unsigned null fk users.id
- created_at datetime not null default current_timestamp
- unique key(member_id, attendance_session_id)

sadhu_streaks:
- id bigint unsigned pk auto_increment
- member_id bigint unsigned unique not null fk member_profiles.id
- current_streak_count int default 0
- longest_streak_count int default 0
- last_attendance_date date null
- created_at datetime not null default current_timestamp
- updated_at datetime not null default current_timestamp on update current_timestamp

service_points:
- id bigint unsigned pk auto_increment
- member_id bigint unsigned unique not null fk member_profiles.id
- points_earned int default 0
- points_claimed int default 0
- total_points int default 0
- last_activity_date date null
- created_at datetime not null default current_timestamp
- updated_at datetime not null default current_timestamp on update current_timestamp

service_point_records:
- id bigint unsigned pk auto_increment
- member_id bigint unsigned not null fk member_profiles.id
- points int not null
- activity_date date not null
- type enum('earn','spend','adjustment') default 'earn'
- reason varchar(255) null
- awarded_by bigint unsigned null fk users.id
- award_session_id bigint unsigned null fk attendance_sessions.id
- created_at datetime not null default current_timestamp

donations:
- id bigint unsigned pk auto_increment
- user_id bigint unsigned not null fk users.id
- amount decimal(15,2) not null
- notes text null
- donation_date datetime not null
- created_at datetime not null default current_timestamp

gallery:
- id bigint unsigned pk auto_increment
- file_url varchar(255) not null
- title varchar(255) null
- description text null
- file_type enum('image','video') default 'image'
- category varchar(100) null
- file_size bigint null
- mime_type varchar(100) null
- status enum('draft','published','archived') default 'draft'
- post_key varchar(80) null
- display_order int not null default 0
- uploaded_by bigint unsigned null fk users.id
- created_at datetime not null default current_timestamp
- updated_at datetime not null default current_timestamp on update current_timestamp
- deleted_at datetime null

Tambahkan juga:
- CREATE DATABASE IF NOT EXISTS ptijs
- USE ptijs
- seed 1 admin dengan email admin@ptijs.local
- komentar singkat per section
```

## 8. Setelah database jadi, cek 3 hal ini

1. Login admin berhasil
2. Register member berhasil dan otomatis bikin `member_profiles`
3. Halaman yang akses attendance, donation, gallery, service points tidak kena error SQL kolom tidak ditemukan

## 9. Resiko yang masih perlu diingat

- Dokumentasi schema lama tidak 100% sama dengan controller
- `donations` dan `users.username` adalah dua titik yang paling rawan mismatch
- Sebagian endpoint cukup fleksibel terhadap nama kolom, tapi auth dan donation lebih sensitif
