const db = require('../config/database');

const parsePositiveInt = (value) => {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const extractCanonicalVerseNumber = (verseLabel) => {
  const match = String(verseLabel || '').match(/\d+/);
  return match ? Number.parseInt(match[0], 10) : null;
};

const normalizePostPayload = (body = {}) => ({
  verse_id: parsePositiveInt(body.verse_id),
  title_override: typeof body.title_override === 'string' ? body.title_override.trim() || null : null,
  caption: typeof body.caption === 'string' ? body.caption.trim() || null : null,
  status: typeof body.status === 'string' ? body.status.trim().toLowerCase() : 'draft',
  scheduled_for: body.scheduled_for || null,
  published_at: body.published_at || null,
});

const sanitizeStatus = (status) => (['draft', 'scheduled', 'published', 'archived'].includes(status) ? status : 'draft');

const getPostSelect = `
  SELECT
    p.id,
    p.verse_id,
    p.title_override,
    p.caption,
    p.status,
    p.scheduled_for,
    p.published_at,
    p.created_at,
    p.updated_at,
    c.chapter_number,
    c.chapter_title,
    c.chapter_slug,
    c.chapter_url,
    v.verse_number,
    v.verse_label,
    v.verse_text,
    v.story_title,
    v.story_text,
    v.story_url,
    v.story_source_url,
    v.story_source_name,
    v.story_status
  FROM dhammapada_posts p
  INNER JOIN dhammapada_verses v ON v.id = p.verse_id
  INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
`;

const mapAdminLibraryRow = (row) => ({
  id: row.id,
  chapter_number: row.chapter_number,
  chapter_title: row.chapter_title,
  verse_number: row.verse_number,
  verse_label: row.verse_label,
  verse_text: row.verse_text,
  story_title: row.story_title,
  story_status: row.story_status,
  story_url: row.story_url,
  story_source_url: row.story_source_url,
  story_has_fallback_link: Boolean((row.story_source_url || row.story_url) && !row.story_text),
});

const mapPostRow = (row) => ({
  id: row.id,
  verse_id: row.verse_id,
  title_override: row.title_override,
  caption: row.caption,
  status: row.status,
  scheduled_for: row.scheduled_for,
  published_at: row.published_at,
  created_at: row.created_at,
  updated_at: row.updated_at,
  chapter_number: row.chapter_number,
  chapter_title: row.chapter_title,
  chapter_slug: row.chapter_slug,
  chapter_url: row.chapter_url,
  verse_number: row.verse_number,
  canonical_verse_number: extractCanonicalVerseNumber(row.verse_label),
  verse_label: row.verse_label,
  verse_text: row.verse_text,
  story_title: row.story_title,
  story_status: row.story_status,
  story_url: row.story_url,
  story_source_url: row.story_source_url,
  story_source_name: row.story_source_name,
  story_has_fallback_link: Boolean((row.story_source_url || row.story_url) && !row.story_text),
  story_fallback_url: row.story_text ? null : (row.story_source_url || row.story_url || null),
});

exports.getPostById = async (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      return res.status(400).json({ success: false, message: 'id post tidak valid.' });
    }

    const [rows] = await db.query(`${getPostSelect} WHERE p.id = ? LIMIT 1`, [postId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Post Dhammapada tidak ditemukan.' });
    }

    return res.status(200).json({
      success: true,
      data: {
        post: mapPostRow(rows[0]),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getLibrary = async (req, res, next) => {
  try {
    const chapterNumber = parsePositiveInt(req.query.chapter_number);
    const storyStatus = typeof req.query.story_status === 'string' ? req.query.story_status.trim().toLowerCase() : '';
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const params = [];
    const where = ['v.deleted_at IS NULL'];

    if (chapterNumber) {
      where.push('c.chapter_number = ?');
      params.push(chapterNumber);
    }

    if (storyStatus) {
      where.push('v.story_status = ?');
      params.push(storyStatus);
    }

    if (search) {
      where.push('(v.verse_text LIKE ? OR v.story_title LIKE ? OR c.chapter_title LIKE ?)');
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const [rows] = await db.query(
      `SELECT
         v.id,
         c.chapter_number,
         c.chapter_title,
         v.verse_number,
         v.verse_label,
         v.verse_text,
         v.story_title,
         v.story_text,
         v.story_url,
         v.story_source_url,
         v.story_status
       FROM dhammapada_verses v
       INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
       WHERE ${where.join(' AND ')}
       ORDER BY c.chapter_number ASC, v.verse_number ASC
       LIMIT 500`,
      params
    );

    res.status(200).json({
      success: true,
      data: {
        total: rows.length,
        items: rows.map(mapAdminLibraryRow),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.createPost = async (req, res, next) => {
  try {
    const payload = normalizePostPayload(req.body);
    if (!payload.verse_id) {
      return res.status(400).json({ success: false, message: 'verse_id wajib diisi.' });
    }

    const [verseRows] = await db.query('SELECT id FROM dhammapada_verses WHERE id = ? AND deleted_at IS NULL LIMIT 1', [payload.verse_id]);
    if (verseRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Verse Dhammapada tidak ditemukan.' });
    }

    const [result] = await db.query(
      `INSERT INTO dhammapada_posts (
         verse_id,
         title_override,
         caption,
         status,
         scheduled_for,
         published_at,
         created_by,
         updated_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        payload.verse_id,
        payload.title_override,
        payload.caption,
        sanitizeStatus(payload.status),
        payload.scheduled_for,
        payload.published_at,
        req.user?.id || null,
        req.user?.id || null,
      ]
    );

    const [rows] = await db.query(`${getPostSelect} WHERE p.id = ? LIMIT 1`, [result.insertId]);
    return res.status(201).json({
      success: true,
      message: 'Post Dhammapada berhasil dibuat.',
      data: {
        post: mapPostRow(rows[0]),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.updatePost = async (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.params.id);
    if (!postId) {
      return res.status(400).json({ success: false, message: 'id post tidak valid.' });
    }

    const payload = normalizePostPayload(req.body);
    const [existingRows] = await db.query('SELECT id FROM dhammapada_posts WHERE id = ? LIMIT 1', [postId]);
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Post Dhammapada tidak ditemukan.' });
    }

    await db.query(
      `UPDATE dhammapada_posts
       SET
         verse_id = COALESCE(?, verse_id),
         title_override = ?,
         caption = ?,
         status = ?,
         scheduled_for = ?,
         published_at = ?,
         updated_by = ?,
         updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        payload.verse_id,
        payload.title_override,
        payload.caption,
        sanitizeStatus(payload.status),
        payload.scheduled_for,
        payload.published_at,
        req.user?.id || null,
        postId,
      ]
    );

    const [rows] = await db.query(`${getPostSelect} WHERE p.id = ? LIMIT 1`, [postId]);
    return res.status(200).json({
      success: true,
      message: 'Post Dhammapada berhasil diperbarui.',
      data: {
        post: mapPostRow(rows[0]),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.schedulePost = async (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.body.post_id);
    const scheduledFor = req.body.scheduled_for || null;

    if (!postId || !scheduledFor) {
      return res.status(400).json({ success: false, message: 'post_id dan scheduled_for wajib diisi.' });
    }

    const [existingRows] = await db.query('SELECT id FROM dhammapada_posts WHERE id = ? LIMIT 1', [postId]);
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Post Dhammapada tidak ditemukan.' });
    }

    await db.query(
      `UPDATE dhammapada_posts
       SET
         status = 'scheduled',
         scheduled_for = ?,
         updated_by = ?,
         updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [scheduledFor, req.user?.id || null, postId]
    );

    const [rows] = await db.query(`${getPostSelect} WHERE p.id = ? LIMIT 1`, [postId]);
    return res.status(200).json({
      success: true,
      message: 'Schedule post Dhammapada berhasil diperbarui.',
      data: {
        post: mapPostRow(rows[0]),
      },
    });
  } catch (error) {
    next(error);
  }
};
