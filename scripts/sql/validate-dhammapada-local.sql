SELECT COUNT(*) AS total_chapter
FROM dhammapada_chapters;

SELECT COUNT(*) AS total_verse
FROM dhammapada_verses
WHERE deleted_at IS NULL;

SELECT COUNT(*) AS total_story_success
FROM dhammapada_verses
WHERE deleted_at IS NULL
  AND story_status IN ('success', 'resolved_by_fallback', 'redirected');

SELECT COUNT(*) AS total_story_failed
FROM dhammapada_verses
WHERE deleted_at IS NULL
  AND story_status = 'failed';

SELECT
  c.chapter_number,
  c.chapter_title,
  v.verse_number,
  v.story_title,
  v.story_status,
  v.story_fetch_method,
  v.story_url
FROM dhammapada_verses v
INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
WHERE v.deleted_at IS NULL
  AND v.story_status IN ('success', 'resolved_by_fallback', 'redirected')
ORDER BY c.chapter_number ASC, v.verse_number ASC
LIMIT 5;

SELECT
  c.chapter_number,
  c.chapter_title,
  v.verse_number,
  v.story_title,
  v.story_status,
  v.story_error_message,
  v.story_url
FROM dhammapada_verses v
INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
WHERE v.deleted_at IS NULL
  AND v.story_status = 'failed'
ORDER BY c.chapter_number ASC, v.verse_number ASC
LIMIT 5;
