const db = require('../config/database');
const dhammapadaGamificationService = require('../services/dhammapadaGamificationService');

const parsePositiveInt = (value) => {
  const parsed = Number.parseInt(String(value), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const normalizeBooleanFlag = (value, fallback = false) => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return value === 1;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return ['1', 'true', 'yes', 'on'].includes(normalized);
  }

  return fallback;
};

const ensurePostExists = async (postId, connection = db) => {
  const [rows] = await connection.query(
    `SELECT
       p.id,
       p.status,
       c.chapter_number,
       c.chapter_title,
       v.verse_number,
       v.verse_label,
       v.story_title
     FROM dhammapada_posts p
     INNER JOIN dhammapada_verses v ON v.id = p.verse_id
     INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
     WHERE p.id = ?
     LIMIT 1`,
    [postId]
  );

  return rows[0] || null;
};

const mapCommentRow = (row) => ({
  id: Number(row.id),
  post_id: Number(row.post_id),
  user_id: Number(row.user_id),
  content: row.content,
  status: row.status,
  created_at: row.created_at,
  updated_at: row.updated_at,
  author_name: row.full_name,
  author_role: row.role,
});

const mapReflectionRow = (row, { includeAuthorIdentity = true } = {}) => {
  const isAnonymous = Boolean(row.is_anonymous);
  const authorName = includeAuthorIdentity ? row.full_name : (isAnonymous ? 'Anonymous' : row.full_name);

  return {
    id: Number(row.id),
    post_id: Number(row.post_id),
    user_id: Number(row.user_id),
    content: row.content,
    is_public: Boolean(row.is_public),
    is_anonymous: isAnonymous,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    author_name: authorName,
    author_role: includeAuthorIdentity ? row.role : (isAnonymous ? null : row.role),
  };
};

const mapReflectionJournalRow = (row) => ({
  id: Number(row.id),
  post_id: Number(row.post_id),
  user_id: Number(row.user_id),
  content: row.content,
  is_public: Boolean(row.is_public),
  is_anonymous: Boolean(row.is_anonymous),
  status: row.status,
  created_at: row.created_at,
  updated_at: row.updated_at,
  moderated_at: row.moderated_at || null,
  post_title: row.title_override || row.story_title || `Dhammapada ${row.verse_label || row.verse_number}`,
  chapter_number: Number(row.chapter_number),
  chapter_title: row.chapter_title,
  chapter_slug: row.chapter_slug || null,
  verse_number: Number(row.verse_number),
  canonical_verse_number: row.canonical_verse_number ? Number(row.canonical_verse_number) : null,
  verse_label: row.verse_label,
});

exports.getComments = async (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.params.postId);
    if (!postId) {
      return res.status(400).json({ success: false, message: 'postId tidak valid.' });
    }

    const post = await ensurePostExists(postId);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post Dhammapada tidak ditemukan.' });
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
         u.full_name,
         u.role
       FROM dhammapada_comments c
       INNER JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ?
         AND c.status = 'active'
       ORDER BY c.created_at DESC`,
      [postId]
    );

    return res.status(200).json({
      success: true,
      data: {
        post: {
          id: post.id,
          status: post.status,
          chapter_number: post.chapter_number,
          chapter_title: post.chapter_title,
          verse_number: post.verse_number,
          verse_label: post.verse_label,
          story_title: post.story_title,
        },
        total: rows.length,
        items: rows.map(mapCommentRow),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.createComment = async (req, res, next) => {
  const connection = await db.getConnection();

  try {
    const postId = parsePositiveInt(req.params.postId);
    const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';

    if (!postId) {
      connection.release();
      return res.status(400).json({ success: false, message: 'postId tidak valid.' });
    }

    if (!content) {
      connection.release();
      return res.status(400).json({ success: false, message: 'Isi komentar wajib diisi.' });
    }

    const post = await ensurePostExists(postId, connection);
    if (!post) {
      connection.release();
      return res.status(404).json({ success: false, message: 'Post Dhammapada tidak ditemukan.' });
    }

    await connection.beginTransaction();

    const [result] = await connection.query(
      `INSERT INTO dhammapada_comments (
         post_id,
         user_id,
         content,
         status
       ) VALUES (?, ?, ?, 'active')`,
      [postId, req.user.id, content]
    );

    const gamification = await dhammapadaGamificationService.recordActivity({
      userId: req.user.id,
      postId,
      activityType: 'comment',
      connection,
    });

    const [rows] = await connection.query(
      `SELECT
         c.id,
         c.post_id,
         c.user_id,
         c.content,
         c.status,
         c.created_at,
         c.updated_at,
         u.full_name,
         u.role
       FROM dhammapada_comments c
       INNER JOIN users u ON u.id = c.user_id
       WHERE c.id = ?
       LIMIT 1`,
      [result.insertId]
    );

    await connection.commit();
    connection.release();

    return res.status(201).json({
      success: true,
      message: 'Komentar berhasil ditambahkan.',
      data: {
        comment: mapCommentRow(rows[0]),
        gamification,
      },
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    next(error);
  }
};

exports.getPublicReflections = async (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.params.postId);
    if (!postId) {
      return res.status(400).json({ success: false, message: 'postId tidak valid.' });
    }

    const post = await ensurePostExists(postId);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post Dhammapada tidak ditemukan.' });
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
         u.full_name,
         u.role
       FROM dhammapada_reflections r
       INNER JOIN users u ON u.id = r.user_id
       WHERE r.post_id = ?
         AND r.status = 'active'
         AND r.is_public = 1
       ORDER BY r.created_at DESC`,
      [postId]
    );

    return res.status(200).json({
      success: true,
      data: {
        post: {
          id: post.id,
          status: post.status,
          chapter_number: post.chapter_number,
          chapter_title: post.chapter_title,
          verse_number: post.verse_number,
          verse_label: post.verse_label,
          story_title: post.story_title,
        },
        total: rows.length,
        items: rows.map((row) => mapReflectionRow(row, { includeAuthorIdentity: false })),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getMyReflections = async (req, res, next) => {
  try {
    const postId = parsePositiveInt(req.params.postId);
    if (!postId) {
      return res.status(400).json({ success: false, message: 'postId tidak valid.' });
    }

    const post = await ensurePostExists(postId);
    if (!post) {
      return res.status(404).json({ success: false, message: 'Post Dhammapada tidak ditemukan.' });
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
         u.full_name,
         u.role
       FROM dhammapada_reflections r
       INNER JOIN users u ON u.id = r.user_id
       WHERE r.post_id = ?
         AND r.user_id = ?
         AND r.status <> 'deleted'
       ORDER BY r.created_at DESC`,
      [postId, req.user.id]
    );

    return res.status(200).json({
      success: true,
      data: {
        total: rows.length,
        items: rows.map((row) => mapReflectionRow(row, { includeAuthorIdentity: true })),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getMyReflectionJournal = async (req, res, next) => {
  try {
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
         p.title_override,
         c.chapter_number,
         c.chapter_title,
         c.chapter_slug,
         v.verse_number,
         CAST(REGEXP_SUBSTR(v.verse_label, '[0-9]+') AS UNSIGNED) AS canonical_verse_number,
         v.verse_label,
         v.story_title
       FROM dhammapada_reflections r
       INNER JOIN dhammapada_posts p ON p.id = r.post_id
       INNER JOIN dhammapada_verses v ON v.id = p.verse_id
       INNER JOIN dhammapada_chapters c ON c.id = v.chapter_id
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC`,
      [req.user.id]
    );

    return res.status(200).json({
      success: true,
      data: {
        total: rows.length,
        items: rows.map(mapReflectionJournalRow),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.createReflection = async (req, res, next) => {
  const connection = await db.getConnection();

  try {
    const postId = parsePositiveInt(req.params.postId);
    const content = typeof req.body.content === 'string' ? req.body.content.trim() : '';
    const isPublic = normalizeBooleanFlag(req.body.is_public, true);
    const isAnonymous = normalizeBooleanFlag(req.body.is_anonymous, false);

    if (!postId) {
      connection.release();
      return res.status(400).json({ success: false, message: 'postId tidak valid.' });
    }

    if (!content) {
      connection.release();
      return res.status(400).json({ success: false, message: 'Isi refleksi wajib diisi.' });
    }

    const post = await ensurePostExists(postId, connection);
    if (!post) {
      connection.release();
      return res.status(404).json({ success: false, message: 'Post Dhammapada tidak ditemukan.' });
    }

    await connection.beginTransaction();

    const [result] = await connection.query(
      `INSERT INTO dhammapada_reflections (
         post_id,
         user_id,
         content,
         is_public,
         is_anonymous,
         status
       ) VALUES (?, ?, ?, ?, ?, 'active')`,
      [postId, req.user.id, content, isPublic ? 1 : 0, isAnonymous ? 1 : 0]
    );

    const gamification = await dhammapadaGamificationService.recordActivity({
      userId: req.user.id,
      postId,
      activityType: 'reflection',
      connection,
      isAnonymousReflection: Boolean(isPublic && isAnonymous),
    });

    const [rows] = await connection.query(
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
         u.full_name,
         u.role
       FROM dhammapada_reflections r
       INNER JOIN users u ON u.id = r.user_id
       WHERE r.id = ?
       LIMIT 1`,
      [result.insertId]
    );

    await connection.commit();
    connection.release();

    return res.status(201).json({
      success: true,
      message: 'Refleksi berhasil disimpan.',
      data: {
        reflection: mapReflectionRow(rows[0], { includeAuthorIdentity: true }),
        gamification,
      },
    });
  } catch (error) {
    await connection.rollback();
    connection.release();
    next(error);
  }
};
