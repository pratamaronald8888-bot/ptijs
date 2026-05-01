# Dhammapada Scraper

Scraper ini mengambil seluruh data Dhammapada dari website Samaggi Phala dan menghasilkan output siap impor ke database.

## Teknologi

- Node.js
- `axios`
- `cheerio`

## File Yang Dihasilkan

- `output/dhammapada.json`
- `output/dhammapada.csv`
- `output/dhammapada.sql`
- `output/errors.log`

## Cara Menjalankan

1. Pastikan dependensi sudah terpasang:

```bash
npm install
```

2. Jalankan scraper:

```bash
node scripts/scrape-dhammapada.js
```

## Perilaku Scraper

- Mengambil daftar bab dari halaman utama Dhammapada
- Mengambil seluruh ayat dari tiap halaman bab
- Mengambil seluruh cerita dari tiap halaman cerita
- Membersihkan HTML dan merapikan whitespace
- Mempertahankan paragraf untuk isi cerita
- Menggunakan delay acak 500-1000ms antar request
- Retry maksimal 3 kali jika request gagal
- Mencatat error ke `output/errors.log` tanpa menghentikan seluruh proses
- Menghindari fetch cerita yang sama berulang kali dengan cache internal

## Struktur Data

Setiap record output berisi:

- `chapter_number`
- `chapter_title`
- `chapter_slug`
- `chapter_url`
- `verse_number`
- `verse_label`
- `verse_text`
- `story_title`
- `story_slug`
- `story_url`
- `story_text`
- `source_name`
- `source_url`

## Catatan

- File SQL memakai format `INSERT INTO dhammapada_entries (...) VALUES ...;`
- `source_url` diisi `story_url` jika ada, jika tidak maka memakai `chapter_url`
- Script akan menampilkan ringkasan validasi di akhir proses
