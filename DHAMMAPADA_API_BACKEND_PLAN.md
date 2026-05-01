# Dhammapada API Backend Plan

## Analisis Output Existing

- Sumber import utama untuk PTIJS sebaiknya memakai `output/dhammapada.backfilled.json`, bukan export SQL mentah, karena JSON lebih aman untuk proses upsert dan pemetaan `chapter_id`.
- `output/dhammapada.backfilled.sql` sudah berguna sebagai artefak audit/export, tetapi tidak ideal sebagai sumber import utama aplikasi karena struktur target PTIJS dinormalisasi menjadi tabel chapter dan verse.
- `output/backfill-summary.json` sudah cukup untuk baseline kualitas data dan dapat dipakai sebagai input monitoring setelah import.

Ringkasan dataset saat dianalisis:

- Total record: `423`
- Chapter unik di file backfill: `25`
- Verse dengan `story_url`: `423`
- Verse dengan story sukses (`success`, `resolved_by_fallback`, `redirected`): `386`
- Verse dengan story gagal: `37`
- Catatan kualitas data: chapter `23` tidak muncul di output existing, sehingga validator import perlu menangkap mismatch chapter/verse secara eksplisit.

## Schema PTIJS

### `dhammapada_chapters`

- Menyimpan metadata chapter sekali saja.
- Kunci unik:
  - `chapter_number`
  - `chapter_slug`

Kolom utama:

- `chapter_number`
- `chapter_slug`
- `chapter_title`
- `chapter_url`
- `source_name`
- `source_url`

### `dhammapada_verses`

- Menyimpan satu row per ayat.
- FK ke `dhammapada_chapters.id`.
- Kunci unik: `(chapter_id, verse_number)`.

Kolom utama:

- `verse_number`
- `verse_label`
- `verse_text`
- `story_title`
- `story_slug`
- `story_url`
- `story_text`
- `story_status`
- `story_error_message`
- `story_source_url`
- `story_source_name`
- `story_fetch_method`
- `story_last_checked_at`
- `source_name`
- `source_url`

## Import Lokal/Testing

Script:

- `backend/scripts/import-dhammapada-local.js`
- `backend/scripts/validate-dhammapada-local.js`

Karakteristik:

- hanya menerima target DB lokal/testing
- menolak `NODE_ENV=production`
- menolak host non-lokal
- apply migrasi dulu
- upsert chapter
- upsert verse
- tidak menyentuh production

## Rekomendasi API Backend

### 1. List chapter

`GET /api/dhammapada/chapters`

Respons minimal:

- `chapter_number`
- `chapter_slug`
- `chapter_title`
- `chapter_url`
- `total_verses`
- `story_success_count`

Query utama:

```sql
SELECT
  c.id,
  c.chapter_number,
  c.chapter_slug,
  c.chapter_title,
  c.chapter_url,
  COUNT(v.id) AS total_verses,
  SUM(CASE WHEN v.story_status IN ('success', 'resolved_by_fallback', 'redirected') THEN 1 ELSE 0 END) AS story_success_count
FROM dhammapada_chapters c
LEFT JOIN dhammapada_verses v ON v.chapter_id = c.id AND v.deleted_at IS NULL
GROUP BY c.id
ORDER BY c.chapter_number ASC;
```

### 2. List verses by chapter

`GET /api/dhammapada/chapters/:chapterSlug/verses`

Respons minimal:

- chapter metadata
- array verse:
  - `verse_number`
  - `verse_label`
  - `verse_text`
  - `story_title`
  - `story_status`
  - `story_url`

### 3. Get verse detail

`GET /api/dhammapada/chapters/:chapterSlug/verses/:verseNumber`

Respons detail:

- chapter metadata
- verse metadata
- story metadata
- `story_text`
- `story_status`
- `story_error_message`
- `story_source_url`
- `story_source_name`
- `story_fetch_method`
- `story_last_checked_at`

Fallback backend:

- Jika `story_text` kosong, API tetap mengembalikan `story_url`.
- Tambahkan field `story_fallback_mode: 'external_url'` bila `story_text` tidak tersedia tetapi `story_url` ada.

### 4. Get scheduled Dhammapada post

Disarankan memakai tabel terpisah pada fase berikutnya:

### `dhammapada_post_schedule`

- `id`
- `verse_id`
- `scheduled_for`
- `status` (`draft`, `scheduled`, `published`, `skipped`)
- `delivery_channel` (`web`, `push`, `email`, `all`)
- `published_at`
- `created_by`
- `created_at`
- `updated_at`

Endpoint yang disarankan:

- `GET /api/dhammapada/scheduled/next`
- `GET /api/dhammapada/scheduled/today`
- `POST /api/dhammapada/scheduled/admin`

### 5. Admin sync/review endpoint

Untuk operasi data ke depan, backend akan terbantu jika ada endpoint internal/admin:

- `GET /api/dhammapada/admin/import-summary`
- `GET /api/dhammapada/admin/story-failures`

Ini berguna untuk memonitor record gagal tanpa harus membaca file output scraper langsung.
