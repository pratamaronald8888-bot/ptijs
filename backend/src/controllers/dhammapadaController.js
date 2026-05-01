const db = require('../config/database');

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const SEARCH_SYNONYM_MAP = {
  marah: ['kebencian', 'kodha', 'emosi'],
  sedih: ['duka', 'kehilangan', 'penderitaan'],
  tenang: ['damai', 'batin', 'pikiran'],
  takut: ['cemas', 'khawatir', 'gelisah'],
  nafsu: ['tanha', 'keinginan'],
  bunga: ['puppha'],
};

const SEARCH_TOPIC_BOOSTS = [
  {
    terms: ['marah', 'kebencian', 'kodha', 'emosi'],
    chapter_numbers: [17],
    label: 'KODHA VAGGA - Kemarahan',
  },
  {
    terms: ['nafsu', 'tanha', 'keinginan'],
    chapter_numbers: [24],
    label: 'TANHA VAGGA - Nafsu keinginan',
  },
  {
    terms: ['bunga', 'puppha'],
    chapter_numbers: [4],
    label: 'PUPPHA VAGGA - Bunga bunga',
  },
  {
    terms: ['dunia', 'loka'],
    chapter_numbers: [13],
    label: 'LOKA VAGGA - Dunia',
  },
  {
    terms: ['gajah', 'naga'],
    chapter_numbers: [23],
    label: 'NAGA VAGGA - Gajah',
  },
];

const parsePositiveInt = (value) => {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const extractCanonicalVerseNumber = (verseLabel) => {
  const match = String(verseLabel || '').match(/\d+/);
  return match ? Number.parseInt(match[0], 10) : null;
};

const mapVerseRow = (row) => ({
  id: row.id,
  chapter_number: row.chapter_number,
  chapter_title: row.chapter_title,
  chapter_slug: row.chapter_slug,
  chapter_url: row.chapter_url,
  verse_number: row.verse_number,
  canonical_verse_number: extractCanonicalVerseNumber(row.verse_label),
  verse_label: row.verse_label,
  verse_text: row.verse_text,
  story_title: row.story_title,
  story_slug: row.story_slug,
  story_url: row.story_url,
  story_text: row.story_text,
  story_status: row.story_status,
  story_error_message: row.story_error_message,
  story_source_url: row.story_source_url,
  story_source_name: row.story_source_name,
  story_fetch_method: row.story_fetch_method,
  story_last_checked_at: row.story_last_checked_at,
  source_name: row.source_name,
  source_url: row.source_url,
  story_has_fallback_link: Boolean((row.story_source_url || row.story_url) && !row.story_text),
  story_fallback_url: row.story_text ? null : (row.story_source_url || row.story_url || null),
});

const mapSearchRow = (row) => ({
  verse_id: Number(row.verse_id),
  chapter_number: Number(row.chapter_number),
  chapter_title: row.chapter_title,
  verse_number: Number(row.verse_number),
  canonical_verse_number: extractCanonicalVerseNumber(row.verse_label),
  verse_label: row.verse_label,
  verse_text: row.verse_text,
  verse_preview: row.verse_text,
  story_title: row.story_title,
  score: row.score ? Number(row.score) : undefined,
});

const normalizeSearchText = (value) => String(value || '').trim().toLowerCase();

const buildExpandedTerms = (rawQuery) => {
  const baseTerms = normalizeSearchText(rawQuery)
    .split(/\s+/)
    .filter(Boolean);

  const expanded = new Set(baseTerms);

  for (const term of baseTerms) {
    const synonyms = SEARCH_SYNONYM_MAP[term];
    if (Array.isArray(synonyms)) {
      for (const synonym of synonyms) {
        expanded.add(normalizeSearchText(synonym));
      }
    }
  }

  return Array.from(expanded);
};

const getSuggestedTopics = (expandedTerms) => {
  return SEARCH_TOPIC_BOOSTS
    .filter((topic) => topic.terms.some((term) => expandedTerms.includes(term)))
    .map((topic) => topic.label);
};

const computeSearchScore = (row, rawQuery, expandedTerms, suggestedTopics) => {
  const verseText = normalizeSearchText(row.verse_text);
  const storyTitle = normalizeSearchText(row.story_title);
  const chapterTitle = normalizeSearchText(row.chapter_title);
  const normalizedQuery = normalizeSearchText(rawQuery);
  const boostedChapterNumbers = SEARCH_TOPIC_BOOSTS
    .filter((topic) => suggestedTopics.includes(topic.label))
    .flatMap((topic) => topic.chapter_numbers || []);

  let score = 0;

  if (verseText.includes(normalizedQuery)) {
    score += 12;
  }

  if (storyTitle.includes(normalizedQuery)) {
    score += 8;
  }

  if (chapterTitle.includes(normalizedQuery)) {
    score += 7;
  }

  for (const term of expandedTerms) {
    if (!term) {
      continue;
    }

    if (verseText.includes(term)) {
      score += term === normalizedQuery ? 6 : 4;
    }

    if (storyTitle.includes(term)) {
      score += term === normalizedQuery ? 5 : 3;
    }

    if (chapterTitle.includes(term)) {
      score += term === normalizedQuery ? 5 : 3;
    }
  }

  if (boostedChapterNumbers.includes(Number(row.chapter_number))) {
    score += 10;
  }

  return score;
};

const baseVerseSelect = `
  SELECT
    v.id,
    c.chapter_number,
    c.chapter_title,
    c.chapter_slug,
    c.chapter_url,
    v.verse_number,
    v.verse_label,
    v.verse_text,
    v.story_title,
    v.story_slug,
    v.story_url,
    v.story_text,
    v.story_status,
    v.story_error_message,
    v.story_source_url,
    v.story_source_name,
    v.story_fetch_method,
    v.story_last_checked_at,
    v.source_name,
    v.source_url
  FROM dhammapada_verses v
  INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
  WHERE v.deleted_at IS NULL
`;

const postVerseSelect = `
  SELECT
    v.id,
    c.chapter_number,
    c.chapter_title,
    c.chapter_slug,
    c.chapter_url,
    v.verse_number,
    v.verse_label,
    v.verse_text,
    v.story_title,
    v.story_slug,
    v.story_url,
    v.story_text,
    v.story_status,
    v.story_error_message,
    v.story_source_url,
    v.story_source_name,
    v.story_fetch_method,
    v.story_last_checked_at,
    v.source_name,
    v.source_url,
    p.id AS post_id,
    p.title_override,
    p.caption,
    p.status AS post_status,
    p.scheduled_for,
    p.published_at
  FROM dhammapada_posts p
  INNER JOIN dhammapada_verses v ON v.id = p.verse_id
  INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
  WHERE v.deleted_at IS NULL
`;

exports.getChapters = async (_req, res, next) => {
  try {
    const [rows] = await db.query(
      `SELECT
         c.id,
         c.chapter_number,
         c.chapter_slug,
         c.chapter_title,
         c.chapter_url,
         COUNT(v.id) AS total_verses,
         SUM(CASE WHEN v.story_status IN ('success', 'resolved_by_fallback', 'redirected') THEN 1 ELSE 0 END) AS total_story_success,
         SUM(CASE WHEN v.story_status = 'failed' THEN 1 ELSE 0 END) AS total_story_failed
       FROM dhammapada_chapters c
       LEFT JOIN dhammapada_verses v ON v.chapter_id = c.id AND v.deleted_at IS NULL
       GROUP BY c.id
       ORDER BY c.chapter_number ASC`
    );

    res.status(200).json({
      success: true,
      data: {
        total_chapters: rows.length,
        chapters: rows.map((row) => ({
          id: row.id,
          chapter_number: row.chapter_number,
          chapter_slug: row.chapter_slug,
          chapter_title: row.chapter_title,
          chapter_url: row.chapter_url,
          total_verses: Number(row.total_verses || 0),
          total_story_success: Number(row.total_story_success || 0),
          total_story_failed: Number(row.total_story_failed || 0),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getVersesByChapter = async (req, res, next) => {
  try {
    const chapterNumber = parsePositiveInt(req.params.chapterNumber);
    if (!chapterNumber) {
      return res.status(400).json({ success: false, message: 'chapterNumber harus berupa angka positif.' });
    }

    const [rows] = await db.query(
      `${baseVerseSelect}
       AND c.chapter_number = ?
       ORDER BY v.verse_number ASC`,
      [chapterNumber]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Chapter Dhammapada tidak ditemukan.' });
    }

    const chapter = {
      chapter_number: rows[0].chapter_number,
      chapter_title: rows[0].chapter_title,
      chapter_slug: rows[0].chapter_slug,
      chapter_url: rows[0].chapter_url,
    };

    return res.status(200).json({
      success: true,
      data: {
        chapter,
        total_verses: rows.length,
        verses: rows.map(mapVerseRow),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getVerseDetail = async (req, res, next) => {
  try {
    const canonicalVerseNumber = parsePositiveInt(req.params.verseNumber);
    if (!canonicalVerseNumber) {
      return res.status(400).json({ success: false, message: 'verseNumber harus berupa angka positif.' });
    }

    const [rows] = await db.query(
      `${baseVerseSelect}
       AND CAST(REGEXP_SUBSTR(v.verse_label, '[0-9]+') AS UNSIGNED) = ?
       LIMIT 1`,
      [canonicalVerseNumber]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Verse Dhammapada tidak ditemukan.' });
    }

    return res.status(200).json({
      success: true,
      data: {
        verse: mapVerseRow(rows[0]),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getDailyVerse = async (_req, res, next) => {
  try {
    const [scheduledRows] = await db.query(
      `${postVerseSelect}
         AND p.status IN ('scheduled', 'published')
         AND DATE(COALESCE(p.scheduled_for, p.published_at)) = CURRENT_DATE()
       ORDER BY COALESCE(p.published_at, p.scheduled_for) DESC
       LIMIT 1`
    );

    if (scheduledRows.length > 0) {
      return res.status(200).json({
        success: true,
        data: {
          source: 'scheduled_post',
          daily: {
            post_id: scheduledRows[0].post_id,
            title: scheduledRows[0].title_override || scheduledRows[0].story_title || `Dhammapada ${scheduledRows[0].verse_label || scheduledRows[0].verse_number}`,
            caption: scheduledRows[0].caption,
            status: scheduledRows[0].post_status,
            scheduled_for: scheduledRows[0].scheduled_for,
            published_at: scheduledRows[0].published_at,
            verse: mapVerseRow(scheduledRows[0]),
          },
        },
      });
    }

    const offset = Math.floor(Date.now() / DAY_IN_MS) % 423;
    const [fallbackRows] = await db.query(
      `${baseVerseSelect}
       ORDER BY c.chapter_number ASC, v.verse_number ASC
       LIMIT 1 OFFSET ?`,
      [offset]
    );

    if (fallbackRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Library Dhammapada belum tersedia.' });
    }

    return res.status(200).json({
      success: true,
      data: {
        source: 'rotation_fallback',
        daily: {
          title: fallbackRows[0].story_title || `Dhammapada ${fallbackRows[0].verse_label || fallbackRows[0].verse_number}`,
          caption: null,
          status: 'fallback',
          scheduled_for: null,
          published_at: null,
          verse: mapVerseRow(fallbackRows[0]),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.searchVerses = async (req, res, next) => {
  try {
    const rawQuery = String(req.query.q || '').trim();
    if (!rawQuery) {
      return res.status(400).json({ success: false, message: 'Parameter q wajib diisi.' });
    }

    const chapterNumber = req.query.chapter ? parsePositiveInt(req.query.chapter) : null;
    if (req.query.chapter && !chapterNumber) {
      return res.status(400).json({ success: false, message: 'Parameter chapter harus berupa angka positif.' });
    }

    const limit = parsePositiveInt(req.query.limit) || 20;
    const safeLimit = Math.min(limit, 50);
    const expandedTerms = buildExpandedTerms(rawQuery);
    const suggestedTopics = getSuggestedTopics(expandedTerms);

    let query = `
      SELECT
        v.id AS verse_id,
        c.chapter_number,
        c.chapter_title,
        v.verse_number,
        v.verse_label,
        v.verse_text,
        v.story_title
      FROM dhammapada_verses v
      INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
      WHERE v.deleted_at IS NULL
    `;

    const params = [];

    if (chapterNumber) {
      query += ' AND c.chapter_number = ?';
      params.push(chapterNumber);
    }

    query += ' ORDER BY c.chapter_number ASC, v.verse_number ASC';

    const [rows] = await db.query(query, params);
    const scoredItems = rows
      .map((row) => {
        const score = computeSearchScore(row, rawQuery, expandedTerms, suggestedTopics);
        return score > 0 ? mapSearchRow({ ...row, score }) : null;
      })
      .filter(Boolean)
      .sort((left, right) => {
        if (right.score !== left.score) {
          return right.score - left.score;
        }

        return (left.canonical_verse_number || left.verse_number) - (right.canonical_verse_number || right.verse_number);
      })
      .slice(0, safeLimit);

    return res.status(200).json({
      success: true,
      data: {
        query: rawQuery,
        chapter_filter: chapterNumber,
        expanded_terms: expandedTerms,
        suggested_topics: suggestedTopics,
        total: scoredItems.length,
        limit: safeLimit,
        items: scoredItems,
      },
    });
  } catch (error) {
    next(error);
  }
};
