# PTIJS Deploy Package

Folder ini adalah paket deploy bersih untuk menjalankan PTIJS di server menggunakan Docker Compose.

## Isi Paket

- `docker-compose.yml`: stack production untuk MySQL, backend, frontend, dan phpMyAdmin opsional
- `backend/`: source backend minimal tanpa `node_modules`, tanpa `.env`, tanpa test
- `frontend/`: frontend yang sudah dibuild (`dist`) dan image nginx ringan
- `database/schema.sql`: schema hasil `mysqldump --no-data`, tanpa data
- `.env.example`: template environment production
- `start.sh`: helper untuk build dan menjalankan stack
- `setup-db.sh`: helper import schema manual jika volume MySQL sudah pernah dibuat

## Cara Pakai di Server

1. Copy folder `ptijs-deploy/` ke laptop server.
2. Masuk ke folder tersebut.
3. Buat file `.env` dari `.env.example`.
4. Isi semua password, IP/domain server, dan port yang ingin dipakai.
5. Jalankan:

```sh
docker compose up -d --build
```

## Inisialisasi Database

- `schema.sql` akan otomatis diimport saat container MySQL pertama kali dibuat dan volume `ptijs_mysql_data` masih kosong.
- Jika volume MySQL sudah pernah ada, file init bawaan MySQL tidak dijalankan lagi. Gunakan `setup-db.sh` untuk import manual.

## Perintah Penting

Menjalankan stack:

```sh
./start.sh
```

Import schema manual:

```sh
./setup-db.sh
```

Menyalakan phpMyAdmin opsional:

```sh
docker compose --profile tools up -d phpmyadmin
```

Melihat status container:

```sh
docker compose ps
```

Melihat log:

```sh
docker compose logs -f backend
docker compose logs -f frontend
docker compose logs -f mysql
```

## Catatan

- Paket ini tidak membawa `.env` asli.
- Paket ini tidak membawa data database.
- Paket ini tidak membawa upload media dari laptop pribadi.
- Jika ingin database benar-benar fresh, hapus volume lama sebelum start:

```sh
docker compose down -v
docker compose up -d --build
```
