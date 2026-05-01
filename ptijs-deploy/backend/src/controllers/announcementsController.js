const db = require('../config/database');
const {
  getIsoDateTimeParts,
  getWeekOfMonth,
  parseAppDateTime,
  toDayOfWeek,
} = require('../utils/appDateTime');

const parseBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
    if (['0', 'false', 'no', 'off', ''].includes(normalized)) return false;
  }
  return fallback;
};

const parseNullableInt = (value) => {
  if (value === null || typeof value === 'undefined' || value === '') {
    return null;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? null : parsed;
};

const normalizeTimeValue = (value) => {
  if (!value) return null;
  const raw = String(value).trim();
  const match = raw.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  return `${match[1]}:${match[2]}:${match[3] || '00'}`;
};

const getMonthsDiff = (startDate, endDate) =>
  (endDate.getFullYear() - startDate.getFullYear()) * 12 + (endDate.getMonth() - startDate.getMonth());

const ensureAnnouncementsTable = async () => true;

const normalizeAnnouncementPayload = (body = {}, file = null) => {
  const uploadedPath = file ? `/uploads/announcements/${file.filename}` : null;
  const mediaType = file ? (String(file.mimetype || '').startsWith('video/') ? 'video' : 'image') : null;

  return {
    title: typeof body.title === 'string' ? body.title.trim() : '',
    summary: typeof body.summary === 'string' ? body.summary.trim() || null : null,
    content: typeof body.content === 'string' ? body.content.trim() : '',
    cover_image: uploadedPath || (typeof body.cover_image === 'string' ? body.cover_image.trim() || null : null),
    media_type: mediaType || (typeof body.media_type === 'string' ? body.media_type.trim().toLowerCase() : 'image'),
    audience: typeof body.audience === 'string' ? body.audience.trim().toLowerCase() : 'all',
    status: typeof body.status === 'string' ? body.status.trim().toLowerCase() : 'draft',
    is_pinned: parseBoolean(body.is_pinned, false),
    published_at: body.published_at || null,
    expires_at: body.expires_at || null,
    recurrence_enabled: parseBoolean(body.recurrence_enabled, false),
    recurrence_pattern: typeof body.recurrence_pattern === 'string' ? body.recurrence_pattern.trim().toLowerCase() : null,
    recurrence_day_of_week: parseNullableInt(body.recurrence_day_of_week),
    recurrence_week_of_month: parseNullableInt(body.recurrence_week_of_month),
    recurrence_day_of_month: parseNullableInt(body.recurrence_day_of_month),
    recurrence_month_of_year: parseNullableInt(body.recurrence_month_of_year),
    recurrence_time: normalizeTimeValue(body.recurrence_time),
    recurrence_limit: parseNullableInt(body.recurrence_limit),
  };
};

const sanitizeAnnouncementPayload = (payload) => {
  const safeAudience = ['public', 'member', 'all', 'donor'].includes(payload.audience) ? payload.audience : 'all';
  const safeStatus = ['draft', 'published', 'archived'].includes(payload.status) ? payload.status : 'draft';
  const safeMediaType = ['image', 'video'].includes(payload.media_type) ? payload.media_type : 'image';
  const safePattern = ['weekly', 'monthly_date', 'monthly_weekday', 'yearly_date'].includes(payload.recurrence_pattern)
    ? payload.recurrence_pattern
    : null;

  return {
    ...payload,
    audience: safeAudience,
    status: safeStatus,
    media_type: safeMediaType,
    recurrence_pattern: payload.recurrence_enabled ? safePattern : null,
    recurrence_day_of_week: payload.recurrence_enabled ? payload.recurrence_day_of_week : null,
    recurrence_week_of_month: payload.recurrence_enabled ? payload.recurrence_week_of_month : null,
    recurrence_day_of_month: payload.recurrence_enabled ? payload.recurrence_day_of_month : null,
    recurrence_month_of_year: payload.recurrence_enabled ? payload.recurrence_month_of_year : null,
    recurrence_time: payload.recurrence_enabled ? payload.recurrence_time : null,
    recurrence_limit: payload.recurrence_enabled ? payload.recurrence_limit : null,
  };
};

const mapAnnouncementRow = (row) => ({
  ...row,
  recurrence_enabled: Boolean(row.recurrence_enabled),
  is_pinned: Boolean(row.is_pinned),
});

const announcementSelect = `
  SELECT
    a.id,
    a.title,
    a.summary,
    a.content,
    a.cover_image,
    a.media_type,
    a.audience,
    a.status,
    a.is_pinned,
    a.published_at,
    a.expires_at,
    a.recurrence_enabled,
    a.recurrence_pattern,
    a.recurrence_day_of_week,
    a.recurrence_week_of_month,
    a.recurrence_day_of_month,
    a.recurrence_month_of_year,
    a.recurrence_time,
    a.recurrence_limit,
    a.created_at,
    a.updated_at,
    u.full_name AS created_by_name
  FROM announcements a
  LEFT JOIN users u ON u.id = a.created_by
`;

const getOccurrenceIndex = (row, startDate, now) => {
  switch (row.recurrence_pattern) {
    case 'weekly':
      return Math.floor((now.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24 * 7));
    case 'monthly_date':
    case 'monthly_weekday':
      return getMonthsDiff(startDate, now);
    case 'yearly_date':
      return now.getFullYear() - startDate.getFullYear();
    default:
      return 0;
  }
};

const doesRecurrenceMatchToday = (row, startDate, now) => {
  const nowParts = getIsoDateTimeParts(now);
  const startParts = row.published_at ? getIsoDateTimeParts(parseAppDateTime(row.published_at)) : null;
  const time = nowParts?.time || null;
  const sendTime = row.recurrence_time || startParts?.time || null;

  if (sendTime && time < sendTime) {
    return false;
  }

  switch (row.recurrence_pattern) {
    case 'weekly':
      return toDayOfWeek(now) === Number(row.recurrence_day_of_week || toDayOfWeek(startDate));
    case 'monthly_date':
      return now.getDate() === Number(row.recurrence_day_of_month || startDate.getDate());
    case 'monthly_weekday':
      return (
        toDayOfWeek(now) === Number(row.recurrence_day_of_week || toDayOfWeek(startDate)) &&
        getWeekOfMonth(now) === Number(row.recurrence_week_of_month || getWeekOfMonth(startDate))
      );
    case 'yearly_date':
      return (
        now.getMonth() + 1 === Number(row.recurrence_month_of_year || startDate.getMonth() + 1) &&
        now.getDate() === Number(row.recurrence_day_of_month || startDate.getDate())
      );
    default:
      return false;
  }
};

const isAnnouncementVisible = (row, now = new Date()) => {
  if (row.status !== 'published' || row.deleted_at) {
    return false;
  }

  const startDate = row.published_at ? parseAppDateTime(row.published_at) : parseAppDateTime(row.created_at);
  if (Number.isNaN(startDate.getTime())) {
    return false;
  }

  if (now < startDate) {
    return false;
  }

  if (row.expires_at) {
    const expiresAt = parseAppDateTime(row.expires_at);
    if (!Number.isNaN(expiresAt.getTime()) && now > expiresAt) {
      return false;
    }
  }

  if (!row.recurrence_enabled) {
    return true;
  }

  if (!row.recurrence_pattern) {
    return false;
  }

  if (!doesRecurrenceMatchToday(row, startDate, now)) {
    return false;
  }

  const occurrenceIndex = getOccurrenceIndex(row, startDate, now);
  if (occurrenceIndex < 0) {
    return false;
  }

  if (row.recurrence_limit && occurrenceIndex >= Number(row.recurrence_limit)) {
    return false;
  }

  return true;
};

exports.getPublishedAnnouncements = async (req, res, next) => {
  try {
    await ensureAnnouncementsTable();

    const audience = typeof req.query.audience === 'string' ? req.query.audience.trim().toLowerCase() : null;
    const audienceFilter = ['public', 'member', 'donor'].includes(audience) ? audience : null;
    const params = [];
    const whereClauses = ['a.deleted_at IS NULL', "a.status = 'published'"];

    if (audienceFilter) {
      whereClauses.push("(a.audience = ? OR a.audience = 'all')");
      params.push(audienceFilter);
    }

    const [rows] = await db.query(
      `${announcementSelect}
       WHERE ${whereClauses.join(' AND ')}
       ORDER BY a.is_pinned DESC, COALESCE(a.published_at, a.created_at) DESC, a.id DESC`,
      params
    );

    const now = new Date();
    const mappedRows = rows.map(mapAnnouncementRow);
    const announcements = mappedRows.filter((row) => isAnnouncementVisible(row, now));

    res.status(200).json({
      success: true,
      message: 'Daftar pengumuman berhasil diambil.',
      data: { announcements },
    });
  } catch (error) {
    next(error);
  }
};

exports.getAllAnnouncements = async (req, res, next) => {
  try {
    await ensureAnnouncementsTable();

    const [rows] = await db.query(
      `${announcementSelect}
       WHERE a.deleted_at IS NULL
       ORDER BY a.is_pinned DESC, a.created_at DESC, a.id DESC`
    );

    res.status(200).json({
      success: true,
      message: 'Daftar pengumuman admin berhasil diambil.',
      data: {
        announcements: rows.map(mapAnnouncementRow),
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.createAnnouncement = async (req, res, next) => {
  try {
    await ensureAnnouncementsTable();

    const payload = sanitizeAnnouncementPayload(normalizeAnnouncementPayload(req.body, req.file || null));

    if (!payload.title || !payload.content) {
      return res.status(400).json({ success: false, message: 'Judul dan isi pengumuman wajib diisi.' });
    }

    await db.query(
      `
        INSERT INTO announcements (
          title, summary, content, cover_image, media_type, audience, status, is_pinned,
          published_at, expires_at, recurrence_enabled, recurrence_pattern, recurrence_day_of_week,
          recurrence_week_of_month, recurrence_day_of_month, recurrence_month_of_year,
          recurrence_time, recurrence_limit, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
      `,
      [
        payload.title,
        payload.summary,
        payload.content,
        payload.cover_image,
        payload.media_type,
        payload.audience,
        payload.status,
        payload.is_pinned ? 1 : 0,
        payload.published_at,
        payload.expires_at,
        payload.recurrence_enabled ? 1 : 0,
        payload.recurrence_pattern,
        payload.recurrence_day_of_week,
        payload.recurrence_week_of_month,
        payload.recurrence_day_of_month,
        payload.recurrence_month_of_year,
        payload.recurrence_time,
        payload.recurrence_limit,
        req.user?.id || null,
      ]
    );

    const [rows] = await db.query(
      `${announcementSelect}
       WHERE a.id = LAST_INSERT_ID()
       LIMIT 1`
    );

    res.status(201).json({
      success: true,
      message: 'Pengumuman berhasil dibuat.',
      data: rows[0] ? mapAnnouncementRow(rows[0]) : null,
    });
  } catch (error) {
    next(error);
  }
};

exports.updateAnnouncement = async (req, res, next) => {
  try {
    await ensureAnnouncementsTable();

    const announcementId = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(announcementId)) {
      return res.status(400).json({ success: false, message: 'ID pengumuman tidak valid.' });
    }

    const [existingRows] = await db.query(
      'SELECT id, cover_image, media_type FROM announcements WHERE id = ? AND deleted_at IS NULL LIMIT 1',
      [announcementId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Pengumuman tidak ditemukan.' });
    }

    const payload = sanitizeAnnouncementPayload(normalizeAnnouncementPayload(req.body, req.file || null));
    if (!payload.title || !payload.content) {
      return res.status(400).json({ success: false, message: 'Judul dan isi pengumuman wajib diisi.' });
    }

    await db.query(
      `
        UPDATE announcements
        SET
          title = ?,
          summary = ?,
          content = ?,
          cover_image = ?,
          media_type = ?,
          audience = ?,
          status = ?,
          is_pinned = ?,
          published_at = ?,
          expires_at = ?,
          recurrence_enabled = ?,
          recurrence_pattern = ?,
          recurrence_day_of_week = ?,
          recurrence_week_of_month = ?,
          recurrence_day_of_month = ?,
          recurrence_month_of_year = ?,
          recurrence_time = ?,
          recurrence_limit = ?,
          updated_at = NOW()
        WHERE id = ?
      `,
      [
        payload.title,
        payload.summary,
        payload.content,
        payload.cover_image || existingRows[0].cover_image,
        payload.cover_image ? payload.media_type : existingRows[0].media_type,
        payload.audience,
        payload.status,
        payload.is_pinned ? 1 : 0,
        payload.published_at,
        payload.expires_at,
        payload.recurrence_enabled ? 1 : 0,
        payload.recurrence_pattern,
        payload.recurrence_day_of_week,
        payload.recurrence_week_of_month,
        payload.recurrence_day_of_month,
        payload.recurrence_month_of_year,
        payload.recurrence_time,
        payload.recurrence_limit,
        announcementId,
      ]
    );

    const [rows] = await db.query(
      `${announcementSelect}
       WHERE a.id = ?
       LIMIT 1`,
      [announcementId]
    );

    res.status(200).json({
      success: true,
      message: 'Pengumuman berhasil diperbarui.',
      data: rows[0] ? mapAnnouncementRow(rows[0]) : null,
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteAnnouncement = async (req, res, next) => {
  try {
    await ensureAnnouncementsTable();

    const announcementId = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(announcementId)) {
      return res.status(400).json({ success: false, message: 'ID pengumuman tidak valid.' });
    }

    const [result] = await db.query(
      'UPDATE announcements SET deleted_at = NOW(), updated_at = NOW() WHERE id = ? AND deleted_at IS NULL',
      [announcementId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Pengumuman tidak ditemukan.' });
    }

    res.status(200).json({
      success: true,
      message: 'Pengumuman berhasil dihapus.',
      data: { id: announcementId },
    });
  } catch (error) {
    next(error);
  }
};
