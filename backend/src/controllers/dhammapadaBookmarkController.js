const db = require('../config/database');

const parsePositiveInt = (value) => {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const bookmarkContextSelect = `
  SELECT
    b.id AS bookmark_id,
    b.created_at AS bookmark_created_at,
    v.id AS verse_id,
    c.chapter_number,
    c.chapter_title,
    c.chapter_slug,
    v.verse_number,
    CAST(REGEXP_SUBSTR(v.verse_label, '[0-9]+') AS UNSIGNED) AS canonical_verse_number,
    v.verse_label,
    v.verse_text,
    v.story_title,
    v.story_status,
    CASE WHEN (COALESCE(v.story_source_url, v.story_url) IS NOT NULL AND v.story_text IS NULL) THEN 1 ELSE 0 END AS story_has_fallback_link,
    CASE WHEN v.story_text IS NULL THEN COALESCE(v.story_source_url, v.story_url) ELSE NULL END AS story_fallback_url
  FROM dhammapada_bookmarks b
  INNER JOIN dhammapada_verses v ON v.id = b.verse_id
  INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
`;

const mapBookmarkRow = (row) => ({
  id: Number(row.bookmark_id),
  created_at: row.bookmark_created_at,
  verse_id: Number(row.verse_id),
  chapter_number: Number(row.chapter_number),
  chapter_title: row.chapter_title,
  chapter_slug: row.chapter_slug,
  verse_number: Number(row.verse_number),
  canonical_verse_number: row.canonical_verse_number ? Number(row.canonical_verse_number) : null,
  verse_label: row.verse_label,
  verse_text: row.verse_text,
  story_title: row.story_title,
  story_status: row.story_status,
  story_has_fallback_link: Boolean(row.story_has_fallback_link),
  story_fallback_url: row.story_fallback_url || null,
});

const resolveVerseByCanonicalNumber = async (canonicalVerseNumber, connection = db) => {
  const [rows] = await connection.query(
    `SELECT
       v.id,
       c.chapter_number,
       c.chapter_title,
       c.chapter_slug,
       v.verse_number,
       CAST(REGEXP_SUBSTR(v.verse_label, '[0-9]+') AS UNSIGNED) AS canonical_verse_number,
       v.verse_label
     FROM dhammapada_verses v
     INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
     WHERE v.deleted_at IS NULL
       AND CAST(REGEXP_SUBSTR(v.verse_label, '[0-9]+') AS UNSIGNED) = ?
     LIMIT 1`,
    [canonicalVerseNumber]
  );

  return rows[0] || null;
};

exports.createBookmark = async (req, res, next) => {
  try {
    const canonicalVerseNumber = parsePositiveInt(req.params.verseNumber);
    if (!canonicalVerseNumber) {
      return res.status(400).json({ success: false, message: 'verseNumber harus berupa angka positif.' });
    }

    const verse = await resolveVerseByCanonicalNumber(canonicalVerseNumber);
    if (!verse) {
      return res.status(404).json({ success: false, message: 'Verse Dhammapada tidak ditemukan.' });
    }

    await db.query(
      `INSERT IGNORE INTO dhammapada_bookmarks (
         user_id,
         verse_id
       ) VALUES (?, ?)`,
      [req.user.id, verse.id]
    );

    const [rows] = await db.query(
      `${bookmarkContextSelect}
       WHERE b.user_id = ?
         AND b.verse_id = ?
       LIMIT 1`,
      [req.user.id, verse.id]
    );

    return res.status(200).json({
      success: true,
      message: 'Ayat berhasil disimpan ke favorit.',
      data: {
        is_bookmarked: true,
        bookmark: mapBookmarkRow(rows[0]),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteBookmark = async (req, res, next) => {
  try {
    const canonicalVerseNumber = parsePositiveInt(req.params.verseNumber);
    if (!canonicalVerseNumber) {
      return res.status(400).json({ success: false, message: 'verseNumber harus berupa angka positif.' });
    }

    const verse = await resolveVerseByCanonicalNumber(canonicalVerseNumber);
    if (!verse) {
      return res.status(404).json({ success: false, message: 'Verse Dhammapada tidak ditemukan.' });
    }

    await db.query(
      `DELETE FROM dhammapada_bookmarks
       WHERE user_id = ?
         AND verse_id = ?`,
      [req.user.id, verse.id]
    );

    return res.status(200).json({
      success: true,
      message: 'Ayat dihapus dari favorit.',
      data: {
        is_bookmarked: false,
        verse_id: Number(verse.id),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getMyBookmarks = async (req, res, next) => {
  try {
    const [rows] = await db.query(
      `${bookmarkContextSelect}
       WHERE b.user_id = ?
       ORDER BY b.created_at DESC`,
      [req.user.id]
    );

    return res.status(200).json({
      success: true,
      data: {
        total: rows.length,
        items: rows.map(mapBookmarkRow),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getBookmarkState = async (req, res, next) => {
  try {
    const canonicalVerseNumber = parsePositiveInt(req.params.verseNumber);
    if (!canonicalVerseNumber) {
      return res.status(400).json({ success: false, message: 'verseNumber harus berupa angka positif.' });
    }

    const verse = await resolveVerseByCanonicalNumber(canonicalVerseNumber);
    if (!verse) {
      return res.status(404).json({ success: false, message: 'Verse Dhammapada tidak ditemukan.' });
    }

    const [rows] = await db.query(
      `${bookmarkContextSelect}
       WHERE b.user_id = ?
         AND b.verse_id = ?
       LIMIT 1`,
      [req.user.id, verse.id]
    );

    return res.status(200).json({
      success: true,
      data: {
        is_bookmarked: rows.length > 0,
        bookmark: rows[0] ? mapBookmarkRow(rows[0]) : null,
      },
    });
  } catch (error) {
    next(error);
  }
};
