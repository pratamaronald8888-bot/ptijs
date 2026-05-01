const db = require('../config/database');

const BADGE_CODES = {
  FIRST_COMMENT: 'FIRST_COMMENT',
  FIRST_REFLECTION: 'FIRST_REFLECTION',
  ANONYMOUS_REFLECTION: 'ANONYMOUS_REFLECTION',
  STREAK_3: 'STREAK_3',
  STREAK_7: 'STREAK_7',
};

const ACTIVITY_TYPES = {
  READ_DAILY: 'read',
  COMMENT: 'comment',
  REFLECTION: 'reflection',
};

let badgeIconColumnAvailability = null;

const normalizeDateString = (value) => String(value).slice(0, 10);

const getDateTimeString = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString().slice(0, 19).replace('T', ' ');
};

const getDateOnlyString = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString().slice(0, 10);
};

const toDateIndex = (dateString) => {
  const utcDate = new Date(`${dateString}T00:00:00Z`);
  return Math.floor(utcDate.getTime() / (24 * 60 * 60 * 1000));
};

const computeStreakMetrics = (dateRows, todayDateString) => {
  const uniqueDates = [...new Set((dateRows || []).map((row) => normalizeDateString(row.activity_date || row)))].sort();

  if (uniqueDates.length === 0) {
    return {
      current: 0,
      longest: 0,
    };
  }

  let longest = 1;
  let running = 1;

  for (let index = 1; index < uniqueDates.length; index += 1) {
    const previous = toDateIndex(uniqueDates[index - 1]);
    const current = toDateIndex(uniqueDates[index]);
    if (current - previous === 1) {
      running += 1;
      longest = Math.max(longest, running);
    } else {
      running = 1;
    }
  }

  let current = 0;
  let expectedDateIndex = toDateIndex(todayDateString);

  for (let index = uniqueDates.length - 1; index >= 0; index -= 1) {
    const dateIndex = toDateIndex(uniqueDates[index]);
    if (dateIndex === expectedDateIndex) {
      current += 1;
      expectedDateIndex -= 1;
      continue;
    }

    if (dateIndex < expectedDateIndex) {
      break;
    }
  }

  return {
    current,
    longest,
  };
};

const ensureStatsRow = async (userId, connection = db) => {
  await connection.query(
    `INSERT INTO dhammapada_user_stats (user_id)
     VALUES (?)
     ON DUPLICATE KEY UPDATE user_id = VALUES(user_id)`,
    [userId]
  );
};

const hasBadgeIconColumn = async (connection = db) => {
  if (badgeIconColumnAvailability !== null) {
    return badgeIconColumnAvailability;
  }

  const [rows] = await connection.query(
    `SELECT COUNT(*) AS total
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'dhammapada_badges'
       AND COLUMN_NAME = 'icon'`
  );

  badgeIconColumnAvailability = Number(rows?.[0]?.total || 0) > 0;
  return badgeIconColumnAvailability;
};

const getBadgeMap = async (connection = db) => {
  const supportsIcon = await hasBadgeIconColumn(connection);
  const [rows] = await connection.query(
    supportsIcon
      ? 'SELECT id, code, name, description, icon, category FROM dhammapada_badges'
      : 'SELECT id, code, name, description, NULL AS icon, category FROM dhammapada_badges'
  );

  return new Map(rows.map((row) => [row.code, row]));
};

const awardBadgeIfEligible = async ({ userId, badgeCode, contextValue = null, connection = db }) => {
  const badgeMap = await getBadgeMap(connection);
  const badge = badgeMap.get(badgeCode);

  if (!badge) {
    return null;
  }

  const [result] = await connection.query(
    `INSERT IGNORE INTO dhammapada_user_badges (
       user_id,
       badge_id,
       context_value
     ) VALUES (?, ?, ?)`,
    [userId, badge.id, contextValue]
  );

  if (!result.insertId) {
    return null;
  }

  return {
    code: badge.code,
    name: badge.name,
    description: badge.description,
    icon: badge.icon || null,
    category: badge.category,
    awarded_at: getDateTimeString(),
    context_value: contextValue,
  };
};

const recomputeUserStats = async (userId, connection = db) => {
  await ensureStatsRow(userId, connection);

  const [[commentCountRow]] = await connection.query(
    `SELECT COUNT(*) AS total
     FROM dhammapada_comments
     WHERE user_id = ? AND status <> 'deleted'`,
    [userId]
  );

  const [[reflectionCountRow]] = await connection.query(
    `SELECT COUNT(*) AS total
     FROM dhammapada_reflections
     WHERE user_id = ? AND status <> 'deleted'`,
    [userId]
  );

  const [[activeDaysRow]] = await connection.query(
    `SELECT COUNT(DISTINCT activity_date) AS total
     FROM dhammapada_user_activity
     WHERE user_id = ?`,
    [userId]
  );

  const [readingDates] = await connection.query(
    `SELECT DISTINCT activity_date
     FROM dhammapada_user_activity
     WHERE user_id = ? AND activity_type = 'read'
     ORDER BY activity_date ASC`,
    [userId]
  );

  const [reflectionDates] = await connection.query(
    `SELECT DISTINCT activity_date
     FROM dhammapada_user_activity
     WHERE user_id = ? AND activity_type = 'reflection'
     ORDER BY activity_date ASC`,
    [userId]
  );

  const [[lastReadRow]] = await connection.query(
    `SELECT MAX(created_at) AS value
     FROM dhammapada_user_activity
     WHERE user_id = ? AND activity_type = 'read'`,
    [userId]
  );

  const [[lastCommentRow]] = await connection.query(
    `SELECT MAX(created_at) AS value
     FROM dhammapada_comments
     WHERE user_id = ? AND status <> 'deleted'`,
    [userId]
  );

  const [[lastReflectionRow]] = await connection.query(
    `SELECT MAX(created_at) AS value
     FROM dhammapada_reflections
     WHERE user_id = ? AND status <> 'deleted'`,
    [userId]
  );

  const [[lastActivityRow]] = await connection.query(
    `SELECT MAX(created_at) AS value
     FROM dhammapada_user_activity
     WHERE user_id = ?`,
    [userId]
  );

  const todayDate = getDateOnlyString();
  const readingStreak = computeStreakMetrics(readingDates, todayDate);
  const reflectionStreak = computeStreakMetrics(reflectionDates, todayDate);

  await connection.query(
    `UPDATE dhammapada_user_stats
     SET
       current_reading_streak = ?,
       longest_reading_streak = ?,
       current_reflection_streak = ?,
       longest_reflection_streak = ?,
       total_comments = ?,
       total_reflections = ?,
       total_active_days = ?,
       last_read_at = ?,
       last_comment_at = ?,
       last_reflection_at = ?,
       last_activity_at = ?,
       updated_at = CURRENT_TIMESTAMP
     WHERE user_id = ?`,
    [
      readingStreak.current,
      readingStreak.longest,
      reflectionStreak.current,
      reflectionStreak.longest,
      Number(commentCountRow?.total || 0),
      Number(reflectionCountRow?.total || 0),
      Number(activeDaysRow?.total || 0),
      lastReadRow?.value || null,
      lastCommentRow?.value || null,
      lastReflectionRow?.value || null,
      lastActivityRow?.value || null,
      userId,
    ]
  );

  const [[statsRow]] = await connection.query(
    'SELECT * FROM dhammapada_user_stats WHERE user_id = ? LIMIT 1',
    [userId]
  );

  return statsRow;
};

const collectUserBadges = async (userId, connection = db) => {
  const supportsIcon = await hasBadgeIconColumn(connection);
  const [rows] = await connection.query(
    supportsIcon
      ? `SELECT
           ub.id,
           ub.awarded_at,
           ub.context_value,
           b.code,
           b.name,
           b.description,
           b.icon,
           b.category
         FROM dhammapada_user_badges ub
         INNER JOIN dhammapada_badges b ON b.id = ub.badge_id
         WHERE ub.user_id = ?
         ORDER BY ub.awarded_at DESC`
      : `SELECT
           ub.id,
           ub.awarded_at,
           ub.context_value,
           b.code,
           b.name,
           b.description,
           NULL AS icon,
           b.category
         FROM dhammapada_user_badges ub
         INNER JOIN dhammapada_badges b ON b.id = ub.badge_id
         WHERE ub.user_id = ?
         ORDER BY ub.awarded_at DESC`,
    [userId]
  );

  return rows.map((row) => ({
    id: Number(row.id),
    code: row.code,
    name: row.name,
    description: row.description,
    icon: row.icon || null,
    category: row.category,
    awarded_at: row.awarded_at,
    context_value: row.context_value,
  }));
};

const evaluateBadges = async ({ userId, statsRow, isAnonymousReflection = false, connection = db }) => {
  const newlyAwarded = [];
  const readingStreak = Number(statsRow.current_reading_streak || 0);
  const reflectionStreak = Number(statsRow.current_reflection_streak || 0);
  const bestStreak = Math.max(readingStreak, reflectionStreak);

  if (Number(statsRow.total_comments || 0) >= 1) {
    const badge = await awardBadgeIfEligible({ userId, badgeCode: BADGE_CODES.FIRST_COMMENT, connection });
    if (badge) newlyAwarded.push(badge);
  }

  if (Number(statsRow.total_reflections || 0) >= 1) {
    const badge = await awardBadgeIfEligible({ userId, badgeCode: BADGE_CODES.FIRST_REFLECTION, connection });
    if (badge) newlyAwarded.push(badge);
  }

  if (isAnonymousReflection) {
    const badge = await awardBadgeIfEligible({ userId, badgeCode: BADGE_CODES.ANONYMOUS_REFLECTION, connection });
    if (badge) newlyAwarded.push(badge);
  }

  if (bestStreak >= 3) {
    const badge = await awardBadgeIfEligible({ userId, badgeCode: BADGE_CODES.STREAK_3, connection });
    if (badge) newlyAwarded.push(badge);
  }

  if (bestStreak >= 7) {
    const badge = await awardBadgeIfEligible({ userId, badgeCode: BADGE_CODES.STREAK_7, connection });
    if (badge) newlyAwarded.push(badge);
  }

  return newlyAwarded;
};

const getUserStatsSnapshot = async (userId, connection = db) => {
  await ensureStatsRow(userId, connection);

  const [[statsRow]] = await connection.query(
    'SELECT * FROM dhammapada_user_stats WHERE user_id = ? LIMIT 1',
    [userId]
  );

  const badges = await collectUserBadges(userId, connection);

  return {
    current_reading_streak: Number(statsRow?.current_reading_streak || 0),
    longest_reading_streak: Number(statsRow?.longest_reading_streak || 0),
    current_reflection_streak: Number(statsRow?.current_reflection_streak || 0),
    longest_reflection_streak: Number(statsRow?.longest_reflection_streak || 0),
    total_comments: Number(statsRow?.total_comments || 0),
    total_reflections: Number(statsRow?.total_reflections || 0),
    total_active_days: Number(statsRow?.total_active_days || 0),
    last_read_at: statsRow?.last_read_at || null,
    last_comment_at: statsRow?.last_comment_at || null,
    last_reflection_at: statsRow?.last_reflection_at || null,
    last_activity_at: statsRow?.last_activity_at || null,
    recent_badges: badges.slice(0, 3),
    all_badges: badges,
  };
};

const recordActivity = async ({ userId, postId, activityType, occurredAt = new Date(), connection = db, isAnonymousReflection = false }) => {
  const activityDate = getDateOnlyString(occurredAt);
  const activityDateTime = getDateTimeString(occurredAt);

  if (activityType === ACTIVITY_TYPES.READ_DAILY) {
    const [[existingRead]] = await connection.query(
      `SELECT id
       FROM dhammapada_user_activity
       WHERE user_id = ?
         AND post_id = ?
         AND activity_type = ?
         AND activity_date = ?
       LIMIT 1`,
      [userId, postId, activityType, activityDate]
    );

    if (!existingRead) {
      await connection.query(
        `INSERT INTO dhammapada_user_activity (
           user_id,
           post_id,
           activity_type,
           activity_date,
           created_at
         ) VALUES (?, ?, ?, ?, ?)`,
        [userId, postId, activityType, activityDate, activityDateTime]
      );
    }
  } else {
    await connection.query(
      `INSERT INTO dhammapada_user_activity (
         user_id,
         post_id,
         activity_type,
         activity_date,
         created_at
       ) VALUES (?, ?, ?, ?, ?)`,
      [userId, postId, activityType, activityDate, activityDateTime]
    );
  }

  const statsRow = await recomputeUserStats(userId, connection);
  const newlyAwardedBadges = await evaluateBadges({ userId, statsRow, isAnonymousReflection, connection });
  const snapshot = await getUserStatsSnapshot(userId, connection);

  return {
    stats: snapshot,
    newly_awarded_badges: newlyAwardedBadges,
  };
};

module.exports = {
  ACTIVITY_TYPES,
  BADGE_CODES,
  ensureStatsRow,
  recordActivity,
  getUserStatsSnapshot,
};
