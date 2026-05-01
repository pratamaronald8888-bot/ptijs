const db = require('../config/database');
const {
  ensureNotificationsTable,
  generateDueDonorReminderNotifications,
} = require('../services/notificationService');
const {
  getIsoDateTimeParts,
  getWeekOfMonth,
  parseAppDateTime,
  toDayOfWeek,
} = require('../utils/appDateTime');

const getMonthsDiff = (startDate, endDate) =>
  (endDate.getFullYear() - startDate.getFullYear()) * 12 + (endDate.getMonth() - startDate.getMonth());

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
  if (Number.isNaN(startDate.getTime()) || now < startDate) {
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

  if (!row.recurrence_pattern || !doesRecurrenceMatchToday(row, startDate, now)) {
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

const buildAnnouncementSnippet = (row) => {
  const raw = row.summary || row.content || '';
  const cleaned = String(raw).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.length > 160 ? `${cleaned.slice(0, 157)}...` : cleaned;
};

exports.getMyNotifications = async (req, res) => {
  try {
    const userId = Number.parseInt(req.user?.id, 10);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(401).json({ success: false, message: 'Pengguna belum terautentikasi.' });
    }

    await ensureNotificationsTable();
    await generateDueDonorReminderNotifications(new Date());

    const [userRows] = await db.query(
      'SELECT id, role, is_donor, status FROM users WHERE id = ? LIMIT 1',
      [userId]
    );
    const user = userRows[0];
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const audiences = ['all', 'public'];
    if (user.role === 'member' || user.role === 'admin') {
      audiences.push('member');
    }
    if (Boolean(user.is_donor)) {
      audiences.push('donor');
    }

    let announcementRows = [];
    try {
      const [rows] = await db.query(
        `SELECT
           id, title, summary, content, cover_image, media_type, audience, status, is_pinned,
           published_at, expires_at, recurrence_enabled, recurrence_pattern, recurrence_day_of_week,
           recurrence_week_of_month, recurrence_day_of_month, recurrence_month_of_year, recurrence_time,
           recurrence_limit, created_at, updated_at, deleted_at
         FROM announcements
         WHERE deleted_at IS NULL
           AND status = 'published'
           AND audience IN (${audiences.map(() => '?').join(', ')})
         ORDER BY is_pinned DESC, COALESCE(published_at, created_at) DESC, id DESC`,
        audiences
      );
      announcementRows = rows;
    } catch (error) {
      if (error.code !== 'ER_NO_SUCH_TABLE') {
        throw error;
      }
    }

    const now = new Date();
    const visibleAnnouncementRows = announcementRows
      .filter((row) => isAnnouncementVisible(row, now));
    const announcementNotifications = visibleAnnouncementRows
      .map((row) => ({
        id: `announcement-${row.id}`,
        type: 'announcement',
        title: row.title,
        message: buildAnnouncementSnippet(row),
        summary: row.summary || '',
        content: row.content || '',
        cover_image: row.cover_image || '',
        created_at: row.published_at || row.created_at,
        source_id: row.id,
        metadata: {
          audience: row.audience,
          media_type: row.media_type,
          cover_image: row.cover_image || '',
          is_pinned: Boolean(row.is_pinned),
        },
      }));

    const [notificationRows] = await db.query(
      `SELECT id, type, title, message, metadata, created_at
       FROM user_notifications
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 30`,
      [userId]
    );

    const reminderNotifications = notificationRows.map((row) => ({
      id: `notification-${row.id}`,
      type: row.type,
      title: row.title,
      message: row.message,
      summary: '',
      content: '',
      cover_image: '',
      created_at: row.created_at,
      source_id: row.id,
      metadata: row.metadata ? JSON.parse(row.metadata) : null,
    }));

    const notifications = [...reminderNotifications, ...announcementNotifications]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return res.json({
      success: true,
      data: {
        notifications,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil notifikasi.',
    });
  }
};
