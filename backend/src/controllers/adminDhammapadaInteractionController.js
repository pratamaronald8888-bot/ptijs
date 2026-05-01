const db = require('../config/database');

const parsePositiveInt = (value) => {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const allowedStatuses = ['active', 'hidden', 'deleted'];

const normalizeModerationStatus = (value) => {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return allowedStatuses.includes(normalized) ? normalized : null;
};

const mapCommentRow = (row) => ({
  id: Number(row.id),
  post_id: Number(row.post_id),
  user_id: Number(row.user_id),
  content: row.content,
  status: row.status,
  created_at: row.created_at,
  updated_at: row.updated_at,
  moderated_at: row.moderated_at,
  author_name: row.full_name,
  author_role: row.role,
  chapter_number: row.chapter_number,
  chapter_title: row.chapter_title,
  verse_number: row.verse_number,
  verse_label: row.verse_label,
  post_title: row.title_override || row.story_title || `Dhammapada ${row.verse_label || row.verse_number}`,
});

const mapReflectionRow = (row) => ({
  id: Number(row.id),
  post_id: Number(row.post_id),
  user_id: Number(row.user_id),
  content: row.content,
  is_public: Boolean(row.is_public),
  is_anonymous: Boolean(row.is_anonymous),
  status: row.status,
  created_at: row.created_at,
  updated_at: row.updated_at,
  moderated_at: row.moderated_at,
  author_name: row.full_name,
  author_role: row.role,
  chapter_number: row.chapter_number,
  chapter_title: row.chapter_title,
  verse_number: row.verse_number,
  verse_label: row.verse_label,
  post_title: row.title_override || row.story_title || `Dhammapada ${row.verse_label || row.verse_number}`,
});

exports.getComments = async (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.query.post_id);
    const status = normalizeModerationStatus(req.query.status) || '';
    const params = [];
    const where = ['1 = 1'];

    if (postId) {
      where.push('c.post_id = ?');
      params.push(postId);
    }

    if (status) {
      where.push('c.status = ?');
      params.push(status);
    }

    const [rows] = await db.query(
      `SELECT
         c.id,
         c.post_id,
         c.user_id,
         c.content,
         c.status,
         c.created_at,
         c.updated_at,
         c.moderated_at,
         u.full_name,
         u.role,
         p.title_override,
         c2.chapter_number,
         c2.chapter_title,
         v.verse_number,
         v.verse_label,
         v.story_title
       FROM dhammapada_comments c
       INNER JOIN users u ON u.id = c.user_id
       INNER JOIN dhammapada_posts p ON p.id = c.post_id
       INNER JOIN dhammapada_verses v ON v.id = p.verse_id
       INNER JOIN dhammapada_chapters c2 ON c2.id = v.chapter_id
       WHERE ${where.join(' AND ')}
       ORDER BY c.created_at DESC
       LIMIT 500`,
      params
    );

    return res.status(200).json({
      success: true,
      data: {
        total: rows.length,
        items: rows.map(mapCommentRow),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getReflections = async (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.query.post_id);
    const status = normalizeModerationStatus(req.query.status) || '';
    const params = [];
    const where = ['1 = 1'];

    if (postId) {
      where.push('r.post_id = ?');
      params.push(postId);
    }

    if (status) {
      where.push('r.status = ?');
      params.push(status);
    }

    const [rows] = await db.query(
      `SELECT
         r.id,
         r.post_id,
         r.user_id,
         r.content,
         r.is_public,
         r.is_anonymous,
         r.status,
         r.created_at,
         r.updated_at,
         r.moderated_at,
         u.full_name,
         u.role,
         p.title_override,
         c.chapter_number,
         c.chapter_title,
         v.verse_number,
         v.verse_label,
         v.story_title
       FROM dhammapada_reflections r
       INNER JOIN users u ON u.id = r.user_id
       INNER JOIN dhammapada_posts p ON p.id = r.post_id
       INNER JOIN dhammapada_verses v ON v.id = p.verse_id
       INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
       WHERE ${where.join(' AND ')}
       ORDER BY r.created_at DESC
       LIMIT 500`,
      params
    );

    return res.status(200).json({
      success: true,
      data: {
        total: rows.length,
        items: rows.map(mapReflectionRow),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.moderateComment = async (req, res, next) => {
  try {
    const commentId = parsePositiveInt(req.params.id);
    const status = normalizeModerationStatus(req.body.status);

    if (!commentId) {
      return res.status(400).json({ success: false, message: 'id komentar tidak valid.' });
    }

    if (!status) {
      return res.status(400).json({ success: false, message: 'status moderasi tidak valid.' });
    }

    const [existingRows] = await db.query('SELECT id FROM dhammapada_comments WHERE id = ? LIMIT 1', [commentId]);
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Komentar Dhammapada tidak ditemukan.' });
    }

    await db.query(
      `UPDATE dhammapada_comments
       SET status = ?, moderated_by = ?, moderated_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, req.user.id, commentId]
    );

    return res.status(200).json({
      success: true,
      message: 'Moderasi komentar berhasil diperbarui.',
      data: {
        id: commentId,
        status,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.moderateReflection = async (req, res, next) => {
  try {
    const reflectionId = parsePositiveInt(req.params.id);
    const status = normalizeModerationStatus(req.body.status);

    if (!reflectionId) {
      return res.status(400).json({ success: false, message: 'id refleksi tidak valid.' });
    }

    if (!status) {
      return res.status(400).json({ success: false, message: 'status moderasi tidak valid.' });
    }

    const [existingRows] = await db.query('SELECT id FROM dhammapada_reflections WHERE id = ? LIMIT 1', [reflectionId]);
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Refleksi Dhammapada tidak ditemukan.' });
    }

    await db.query(
      `UPDATE dhammapada_reflections
       SET status = ?, moderated_by = ?, moderated_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [status, req.user.id, reflectionId]
    );

    return res.status(200).json({
      success: true,
      message: 'Moderasi refleksi berhasil diperbarui.',
      data: {
        id: reflectionId,
        status,
      },
    });
  } catch (error) {
    next(error);
  }
};
