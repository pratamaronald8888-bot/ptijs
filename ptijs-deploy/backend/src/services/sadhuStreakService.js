const db = require('../config/database');

const TIER_REWARDS = [
  { flag: 'rewarded_sprout', threshold: 10, label: 'Sprout' },
  { flag: 'rewarded_tree', threshold: 20, label: 'Tree' },
  { flag: 'rewarded_bodhi', threshold: 30, label: 'Bodhi' },
];

const LIFE_POINT_SETTING_KEY = 'life_point_enabled';
const LATE_STREAK_MODE_SETTING_KEY = 'late_streak_mode';
const LATE_STREAK_MODES = {
  STUCK: 'stuck',
  LOSE_POINT: 'lose_point',
  RESET_TO_ZERO: 'reset_to_zero',
};

const STREAK_COLUMNS = {
  owner: 'member_id',
  current: 'current_streak',
  longest: 'longest_streak',
  lastAttendance: 'last_attendance_date',
  lifePoints: 'life_points_balance',
  rewardedSprout: 'rewarded_sprout',
  rewardedTree: 'rewarded_tree',
  rewardedBodhi: 'rewarded_bodhi',
};

const ATTENDANCE_COLUMNS = {
  sessionIdFk: 'session_id',
  attendanceType: 'attendance_type',
  sessionType: 'session_type',
  adminOverrideType: 'admin_override_type',
  adminOverrideBy: 'admin_override_by',
  adminOverrideAt: 'admin_override_at',
  recordedAt: 'recorded_at',
  attendanceTypeUsesTiming: true,
};

const normalizeDateOnly = (value) => {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  return String(value).replace('T', ' ').slice(0, 10);
};

const normalizeDateTime = (value) => {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return value.toISOString().slice(0, 19).replace('T', ' ');
  }

  return String(value).replace('T', ' ').slice(0, 19);
};

const toBoolean = (value) => value === true || value === 1 || value === '1' || value === 'true';
const normalizeLateStreakMode = (value) => {
  const normalized = String(value || '')
    .trim()
    .toLowerCase();

  if (normalized === LATE_STREAK_MODES.LOSE_POINT) {
    return LATE_STREAK_MODES.LOSE_POINT;
  }

  if (normalized === LATE_STREAK_MODES.RESET_TO_ZERO) {
    return LATE_STREAK_MODES.RESET_TO_ZERO;
  }

  return LATE_STREAK_MODES.STUCK;
};

const getStreakColumns = async () => STREAK_COLUMNS;

const getAttendanceColumns = async () => ATTENDANCE_COLUMNS;

const getMemberProfileId = async (userId, connection = db) => {
  const [rows] = await connection.query('SELECT id FROM member_profiles WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0]?.id || null;
};

const getStreakOwnerId = async (userId, ownerColumn, connection = db) => {
  if (ownerColumn === 'user_id') {
    return userId;
  }

  return getMemberProfileId(userId, connection);
};

const getTierForStreak = (streak) => {
  const value = Number(streak || 0);

  if (value >= 30) {
    return 'Bodhi';
  }

  if (value >= 20) {
    return 'Tree';
  }

  if (value >= 10) {
    return 'Sprout';
  }

  return 'Seed';
};

const getSadhuLevel = (streak) => {
  const value = Number(streak || 0);

  if (value >= 30) {
    return 3;
  }

  if (value >= 20) {
    return 2;
  }

  if (value >= 10) {
    return 1;
  }

  return 0;
};

const isAttendancePresent = (value) => {
  const normalized = String(value || '').toLowerCase();
  return normalized === 'present' || normalized === 'on_time' || normalized === 'late';
};

const isAttendanceOnTimeForStreak = (value) => {
  const normalized = String(value || '').toLowerCase();
  return normalized === 'on_time' || normalized === 'present';
};

const isAttendanceLate = (value) => String(value || '').toLowerCase() === 'late';

const ensureSchema = async () => true;

const getLifePointEnabled = async (connection = db) => {
  await ensureSchema(connection);
  const [rows] = await connection.query(
    'SELECT setting_value FROM app_settings WHERE setting_key = ? LIMIT 1',
    [LIFE_POINT_SETTING_KEY]
  );

  return toBoolean(rows[0]?.setting_value ?? '1');
};

const setLifePointEnabled = async (enabled, connection = db) => {
  await ensureSchema(connection);
  await connection.query(
    `INSERT INTO app_settings (setting_key, setting_value)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = CURRENT_TIMESTAMP`,
    [LIFE_POINT_SETTING_KEY, enabled ? '1' : '0']
  );

  return { life_point_enabled: Boolean(enabled) };
};

const getLateStreakMode = async (connection = db) => {
  await ensureSchema(connection);
  const [rows] = await connection.query(
    'SELECT setting_value FROM app_settings WHERE setting_key = ? LIMIT 1',
    [LATE_STREAK_MODE_SETTING_KEY]
  );

  return normalizeLateStreakMode(rows[0]?.setting_value);
};

const setLateStreakMode = async (mode, connection = db) => {
  await ensureSchema(connection);
  const normalizedMode = normalizeLateStreakMode(mode);
  await connection.query(
    `INSERT INTO app_settings (setting_key, setting_value)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = CURRENT_TIMESTAMP`,
    [LATE_STREAK_MODE_SETTING_KEY, normalizedMode]
  );

  return { late_streak_mode: normalizedMode };
};

const getSadhuStreakSettings = async (connection = db) => ({
  life_point_enabled: await getLifePointEnabled(connection),
  late_streak_mode: await getLateStreakMode(connection),
});

const updateSadhuStreakSettings = async ({ lifePointEnabled, lateStreakMode }, connection = db) => {
  await ensureSchema(connection);

  if (typeof lifePointEnabled !== 'undefined') {
    await setLifePointEnabled(lifePointEnabled, connection);
  }

  if (typeof lateStreakMode !== 'undefined') {
    await setLateStreakMode(lateStreakMode, connection);
  }

  return getSadhuStreakSettings(connection);
};

const getEffectiveAttendanceMap = async (sessionId, connection = db) => {
  const columns = await getAttendanceColumns(connection);

  if (!columns.sessionIdFk || !columns.attendanceType) {
    throw new Error('Attendance schema is not supported');
  }

  const effectiveSelect = columns.adminOverrideType
    ? `COALESCE(ar.${columns.adminOverrideType}, ar.${columns.attendanceType})`
    : `ar.${columns.attendanceType}`;

  const [rows] = await connection.query(
    `SELECT
       mp.user_id,
       mp.id AS member_id,
       ar.id AS attendance_record_id,
       ${effectiveSelect} AS effective_attendance_type
     FROM attendance_records ar
     JOIN member_profiles mp ON mp.id = ar.member_id
     WHERE ar.${columns.sessionIdFk} = ?`,
    [sessionId]
  );

  return new Map(rows.map((row) => [Number(row.user_id), row]));
};

const getRoster = async (connection = db) => {
  const [rows] = await connection.query(
    `SELECT u.id AS user_id, mp.id AS member_id
     FROM users u
     JOIN member_profiles mp ON mp.user_id = u.id
     WHERE u.role = 'member'
       AND u.status = 'active'`
  );

  return rows.map((row) => ({
    user_id: Number(row.user_id),
    member_id: Number(row.member_id),
  }));
};

const recomputeStreakRowsFromClosedSessions = async (connection = db) => {
  await ensureSchema(connection);
  const streakColumns = await getStreakColumns(connection);
  const roster = await getRoster(connection);
  const lateStreakMode = await getLateStreakMode(connection);

  if (!roster.length || !streakColumns.current || !streakColumns.longest || !streakColumns.lastAttendance) {
    return;
  }

  const [sessions] = await connection.query(
    `SELECT s.id, s.session_date
     FROM attendance_sessions s
     WHERE s.status = 'closed'
       AND EXISTS (
         SELECT 1
         FROM attendance_records ar
         WHERE ar.session_id = s.id
       )
     ORDER BY s.id ASC`
  );

  const streakState = new Map();

  for (const member of roster) {
    const ownerId = streakColumns.owner === 'member_id' ? member.member_id : member.user_id;
    streakState.set(member.user_id, {
      ownerId,
      userId: member.user_id,
      memberId: member.member_id,
      current_streak: 0,
      longest_streak: 0,
      last_attendance_date: null,
    });
  }

  for (const session of sessions) {
    const attendanceMap = await getEffectiveAttendanceMap(Number(session.id), connection);
    const normalizedSessionDate = normalizeDateOnly(session.session_date);

    for (const member of roster) {
      const current = streakState.get(member.user_id);
      const effectiveType = attendanceMap.get(member.user_id)?.effective_attendance_type;
      const onTime = isAttendanceOnTimeForStreak(effectiveType);
      const late = isAttendanceLate(effectiveType);

      if (onTime) {
        current.current_streak += 1;
        current.longest_streak = Math.max(current.longest_streak, current.current_streak);
        current.last_attendance_date = normalizedSessionDate;
      } else if (late) {
        if (lateStreakMode === LATE_STREAK_MODES.LOSE_POINT) {
          current.current_streak = Math.max(current.current_streak - 1, 0);
        } else if (lateStreakMode === LATE_STREAK_MODES.RESET_TO_ZERO) {
          current.current_streak = 0;
        }
        current.last_attendance_date = normalizedSessionDate;
      } else {
        current.current_streak = 0;
      }
    }
  }

  for (const current of streakState.values()) {
    const [existing] = await connection.query(
      `SELECT ${streakColumns.owner} AS owner_id,
              ${streakColumns.lifePoints} AS life_points_balance,
              ${streakColumns.rewardedSprout} AS rewarded_sprout,
              ${streakColumns.rewardedTree} AS rewarded_tree,
              ${streakColumns.rewardedBodhi} AS rewarded_bodhi
       FROM sadhu_streaks
       WHERE ${streakColumns.owner} = ?
       LIMIT 1`,
      [current.ownerId]
    );

    const existingRow = existing[0] || {
      life_points_balance: 0,
      rewarded_sprout: 0,
      rewarded_tree: 0,
      rewarded_bodhi: 0,
    };

    await upsertStreakRow(
      {
        ownerId: current.ownerId,
        userId: current.userId,
        memberId: current.memberId,
        row: {
          current_streak: current.current_streak,
          longest_streak: current.longest_streak,
          last_attendance_date: current.last_attendance_date,
          life_points_balance: Number(existingRow.life_points_balance || 0),
          rewarded_sprout: Number(existingRow.rewarded_sprout || 0),
          rewarded_tree: Number(existingRow.rewarded_tree || 0),
          rewarded_bodhi: Number(existingRow.rewarded_bodhi || 0),
        },
        columns: streakColumns,
      },
      connection
    );
  }
};

const getStreakRowMap = async (roster, columns, connection = db) => {
  if (!roster.length) {
    return new Map();
  }

  const ownerIds = roster.map((member) => columns.owner === 'member_id' ? member.member_id : member.user_id);
  const placeholders = ownerIds.map(() => '?').join(', ');
  const [rows] = await connection.query(
    `SELECT
       ${columns.owner} AS owner_id,
       ${columns.current} AS current_streak,
       ${columns.longest} AS longest_streak,
       ${columns.lastAttendance} AS last_attendance_date,
       ${columns.lifePoints || '0'} AS life_points_balance,
       ${columns.rewardedSprout || '0'} AS rewarded_sprout,
       ${columns.rewardedTree || '0'} AS rewarded_tree,
       ${columns.rewardedBodhi || '0'} AS rewarded_bodhi
     FROM sadhu_streaks
     WHERE ${columns.owner} IN (${placeholders})`,
    ownerIds
  );

  return new Map(rows.map((row) => [Number(row.owner_id), row]));
};

const getUsageMapForMissedSession = async (missedSessionId, connection = db) => {
  if (!missedSessionId) {
    return new Map();
  }

  const [rows] = await connection.query(
    `SELECT *
     FROM sadhu_life_point_usages
     WHERE missed_session_id = ?
       AND status IN ('pending', 'used')`,
    [missedSessionId]
  );

  return new Map(rows.map((row) => [Number(row.user_id), row]));
};

const insertLifePointLog = async ({ userId, type, amount, sessionId = null, note = null }, connection = db) => {
  await connection.query(
    `INSERT INTO sadhu_life_point_logs (user_id, type, amount, session_id, note, created_at)
     VALUES (?, ?, ?, ?, ?, NOW())`,
    [userId, type, amount, sessionId, note]
  );
};

const upsertStreakRow = async ({ ownerId, userId, memberId, row, columns }, connection = db) => {
  const existingOwnerId = columns.owner === 'member_id' ? memberId : userId;
  const values = [
    row.current_streak,
    row.longest_streak,
    row.last_attendance_date,
    row.life_points_balance,
    row.rewarded_sprout,
    row.rewarded_tree,
    row.rewarded_bodhi,
    existingOwnerId,
  ];

  const [existing] = await connection.query(
    `SELECT ${columns.owner} AS owner_id
     FROM sadhu_streaks
     WHERE ${columns.owner} = ?
     LIMIT 1`,
    [ownerId]
  );

  if (existing.length > 0) {
    await connection.query(
      `UPDATE sadhu_streaks
       SET ${columns.current} = ?,
           ${columns.longest} = ?,
           ${columns.lastAttendance} = ?,
           ${columns.lifePoints} = ?,
           ${columns.rewardedSprout} = ?,
           ${columns.rewardedTree} = ?,
           ${columns.rewardedBodhi} = ?,
           updated_at = NOW()
       WHERE ${columns.owner} = ?`,
      values
    );
    return;
  }

  await connection.query(
    `INSERT INTO sadhu_streaks (
       ${columns.owner},
       ${columns.current},
       ${columns.longest},
       ${columns.lastAttendance},
       ${columns.lifePoints},
       ${columns.rewardedSprout},
       ${columns.rewardedTree},
       ${columns.rewardedBodhi},
       created_at,
       updated_at
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
    [
      ownerId,
      row.current_streak,
      row.longest_streak,
      row.last_attendance_date,
      row.life_points_balance,
      row.rewarded_sprout,
      row.rewarded_tree,
      row.rewarded_bodhi,
    ]
  );
};

const updateMemberSadhuLevel = async (memberId, streak, connection = db) => {
  await connection.query(
    'UPDATE member_profiles SET sadhu_level = ?, updated_at = NOW() WHERE id = ?',
    [getSadhuLevel(streak), memberId]
  );
};

const awardTierLifePoints = async ({ userId, sessionId, previousRow, nextRow }, connection = db) => {
  let rewardCount = 0;

  for (const reward of TIER_REWARDS) {
    if (nextRow.current_streak >= reward.threshold && !previousRow[reward.flag]) {
      nextRow[reward.flag] = 1;
      rewardCount += 1;
      await insertLifePointLog(
        {
          userId,
          type: 'reward',
          amount: 1,
          sessionId,
          note: `Reward tier ${reward.label}`,
        },
        connection
      );
    }
  }

  if (rewardCount > 0) {
    nextRow.life_points_balance += rewardCount;
  }
};

const createPendingUsage = async ({ userId, missedSessionId, streakBeforeMiss }, connection = db) => {
  await connection.query(
    `INSERT INTO sadhu_life_point_usages (
       user_id,
       missed_session_id,
       streak_before_miss,
       status,
       is_used,
       created_at,
       updated_at
     )
     VALUES (?, ?, ?, 'pending', 0, NOW(), NOW())
     ON DUPLICATE KEY UPDATE
       streak_before_miss = VALUES(streak_before_miss),
       updated_at = CURRENT_TIMESTAMP`,
    [userId, missedSessionId, streakBeforeMiss]
  );
};

const expireUsage = async (usageId, connection = db) => {
  await connection.query(
    `UPDATE sadhu_life_point_usages
     SET status = 'expired', expires_at = NOW(), decided_at = NOW(), updated_at = NOW()
     WHERE id = ? AND status = 'pending'`,
    [usageId]
  );
};

const processClosedSession = async (sessionId, sessionDate, connection = db) => {
  await ensureSchema(connection);

  const normalizedSessionDate = normalizeDateOnly(sessionDate);
  const streakColumns = await getStreakColumns(connection);
  const lifePointEnabled = await getLifePointEnabled(connection);
  const lateStreakMode = await getLateStreakMode(connection);
  const roster = await getRoster(connection);

  if (!roster.length || !streakColumns.current || !streakColumns.longest || !streakColumns.lastAttendance || !streakColumns.lifePoints) {
    return;
  }

  const [previousSessionRows] = await connection.query(
    `SELECT s.id
     FROM attendance_sessions s
     WHERE s.status = 'closed'
       AND s.id < ?
       AND EXISTS (
         SELECT 1
         FROM attendance_records ar
         WHERE ar.session_id = s.id
       )
     ORDER BY id DESC
     LIMIT 1`,
    [sessionId]
  );

  const previousSessionId = previousSessionRows[0]?.id ? Number(previousSessionRows[0].id) : null;
  const currentAttendanceMap = await getEffectiveAttendanceMap(sessionId, connection);
  if (currentAttendanceMap.size === 0) {
    return;
  }
  const previousAttendanceMap = previousSessionId
    ? await getEffectiveAttendanceMap(previousSessionId, connection)
    : new Map();
  const streakMap = await getStreakRowMap(roster, streakColumns, connection);
  const usageMap = previousSessionId
    ? await getUsageMapForMissedSession(previousSessionId, connection)
    : new Map();

  for (const member of roster) {
    const ownerId = streakColumns.owner === 'member_id' ? member.member_id : member.user_id;
    const currentRecord = currentAttendanceMap.get(member.user_id) || null;
    const previousRecord = previousAttendanceMap.get(member.user_id) || null;
    const previousUsage = usageMap.get(member.user_id) || null;
    const previousRow = streakMap.get(ownerId) || {
      current_streak: 0,
      longest_streak: 0,
      last_attendance_date: null,
      life_points_balance: 0,
      rewarded_sprout: 0,
      rewarded_tree: 0,
      rewarded_bodhi: 0,
    };

    const nextRow = {
      current_streak: Number(previousRow.current_streak || 0),
      longest_streak: Number(previousRow.longest_streak || 0),
      last_attendance_date: previousRow.last_attendance_date ? normalizeDateOnly(previousRow.last_attendance_date) : null,
      life_points_balance: Number(previousRow.life_points_balance || 0),
      rewarded_sprout: Number(previousRow.rewarded_sprout || 0),
      rewarded_tree: Number(previousRow.rewarded_tree || 0),
      rewarded_bodhi: Number(previousRow.rewarded_bodhi || 0),
    };

    if (previousUsage?.status === 'pending') {
      await expireUsage(previousUsage.id, connection);
    }

    if (isAttendanceOnTimeForStreak(currentRecord?.effective_attendance_type)) {
      if (previousUsage?.status === 'used') {
        nextRow.current_streak = Number(previousUsage.streak_before_miss || 0) + 1;
      } else if (!previousSessionId) {
        nextRow.current_streak = 1;
      } else if (isAttendancePresent(previousRecord?.effective_attendance_type)) {
        const carriedStreak = Number(previousRow.current_streak || 0);
        nextRow.current_streak = carriedStreak > 0 ? carriedStreak + 1 : 1;
      } else {
        nextRow.current_streak = 1;
      }

      nextRow.longest_streak = Math.max(nextRow.longest_streak, nextRow.current_streak);
      nextRow.last_attendance_date = normalizedSessionDate;
      await awardTierLifePoints(
        {
          userId: member.user_id,
          sessionId,
          previousRow,
          nextRow,
        },
        connection
      );
    } else if (isAttendanceLate(currentRecord?.effective_attendance_type)) {
      if (lateStreakMode === LATE_STREAK_MODES.LOSE_POINT) {
        nextRow.current_streak = Math.max(Number(previousRow.current_streak || 0) - 1, 0);
      } else if (lateStreakMode === LATE_STREAK_MODES.RESET_TO_ZERO) {
        nextRow.current_streak = 0;
      } else {
        nextRow.current_streak = Number(previousRow.current_streak || 0);
      }

      nextRow.last_attendance_date = normalizedSessionDate;
    } else {
      nextRow.current_streak = 0;

      if (!isAttendancePresent(currentRecord?.effective_attendance_type) && lifePointEnabled && nextRow.life_points_balance > 0) {
        await createPendingUsage(
          {
            userId: member.user_id,
            missedSessionId: sessionId,
            streakBeforeMiss: Number(previousRow.current_streak || 0),
          },
          connection
        );
      }
    }

    await upsertStreakRow(
      {
        ownerId,
        userId: member.user_id,
        memberId: member.member_id,
        row: nextRow,
        columns: streakColumns,
      },
      connection
    );

    await updateMemberSadhuLevel(member.member_id, nextRow.current_streak, connection);
  }
};

const getPendingUsageForUser = async (userId, connection = db, options = {}) => {
  await ensureSchema(connection);
  const attendanceColumns = await getAttendanceColumns(connection);
  const sessionTypeSelect = attendanceColumns.sessionType
    ? `s.${attendanceColumns.sessionType}`
    : 'NULL';
  const lockClause = options.lock ? ' FOR UPDATE' : '';
  const [rows] = await connection.query(
    `SELECT
       lpu.*,
       s.session_date,
       ${sessionTypeSelect} AS session_type
     FROM sadhu_life_point_usages lpu
     JOIN attendance_sessions s ON s.id = lpu.missed_session_id
     WHERE lpu.user_id = ?
       AND lpu.status = 'pending'
     ORDER BY lpu.created_at DESC
     LIMIT 1${lockClause}`,
    [userId]
  );

  return rows[0] || null;
};

const getStreakSnapshotForUser = async (userId, connection = db) => {
  await ensureSchema(connection);
  const settings = await getSadhuStreakSettings(connection);
  const columns = await getStreakColumns(connection);
  const ownerId = await getStreakOwnerId(userId, columns.owner, connection);

  if (!ownerId || !columns.current || !columns.longest || !columns.lastAttendance) {
    return {
      current_streak: 0,
      longest_streak: 0,
      last_attendance_date: null,
      life_points_balance: 0,
      rewarded_sprout: 0,
      rewarded_tree: 0,
      rewarded_bodhi: 0,
      tier: 'Seed',
      life_point_enabled: settings.life_point_enabled,
      late_streak_mode: settings.late_streak_mode,
      pending_life_point_usage: null,
    };
  }

  const [rows] = await connection.query(
    `SELECT
       ${columns.current} AS current_streak,
       ${columns.longest} AS longest_streak,
       ${columns.lastAttendance} AS last_attendance_date,
       ${columns.lifePoints} AS life_points_balance,
       ${columns.rewardedSprout} AS rewarded_sprout,
       ${columns.rewardedTree} AS rewarded_tree,
       ${columns.rewardedBodhi} AS rewarded_bodhi
     FROM sadhu_streaks
     WHERE ${columns.owner} = ?
     LIMIT 1`,
    [ownerId]
  );

  const row = rows[0] || {
    current_streak: 0,
    longest_streak: 0,
    last_attendance_date: null,
    life_points_balance: 0,
    rewarded_sprout: 0,
    rewarded_tree: 0,
    rewarded_bodhi: 0,
  };

  const pendingUsage = await getPendingUsageForUser(userId, connection, { lock: true });

  return {
    current_streak: Number(row.current_streak || 0),
    longest_streak: Number(row.longest_streak || 0),
    last_attendance_date: row.last_attendance_date ? normalizeDateOnly(row.last_attendance_date) : null,
    life_points_balance: Number(row.life_points_balance || 0),
    rewarded_sprout: Boolean(row.rewarded_sprout),
    rewarded_tree: Boolean(row.rewarded_tree),
    rewarded_bodhi: Boolean(row.rewarded_bodhi),
    tier: getTierForStreak(row.current_streak),
    life_point_enabled: settings.life_point_enabled,
    late_streak_mode: settings.late_streak_mode,
    pending_life_point_usage: pendingUsage
      ? {
          id: Number(pendingUsage.id),
          missed_session_id: Number(pendingUsage.missed_session_id),
          session_date: normalizeDateOnly(pendingUsage.session_date),
          session_type: pendingUsage.session_type || null,
          streak_before_miss: Number(pendingUsage.streak_before_miss || 0),
          expires_at: normalizeDateTime(pendingUsage.expires_at),
          created_at: normalizeDateTime(pendingUsage.created_at),
        }
      : null,
  };
};

const useLifePoint = async (userId, missedSessionId, connection = db) => {
  await ensureSchema(connection);

  if (!(await getLifePointEnabled(connection))) {
    throw new Error('Fitur Life Point sedang nonaktif.');
  }

  const pendingUsage = await getPendingUsageForUser(userId, connection);

  if (!pendingUsage || Number(pendingUsage.missed_session_id) !== Number(missedSessionId)) {
    throw new Error('Life Point hanya bisa dipakai untuk miss terakhir yang masih aktif.');
  }

  const columns = await getStreakColumns(connection);
  const ownerId = await getStreakOwnerId(userId, columns.owner, connection);

  if (!ownerId) {
    throw new Error('Profil member tidak ditemukan.');
  }

  const [rows] = await connection.query(
    `SELECT
       ${columns.lifePoints} AS life_points_balance
     FROM sadhu_streaks
     WHERE ${columns.owner} = ?
     LIMIT 1
     FOR UPDATE`,
    [ownerId]
  );

  const currentBalance = Number(rows[0]?.life_points_balance || 0);

  if (currentBalance <= 0) {
    throw new Error('Life Point kamu sudah habis.');
  }

  const [updateResult] = await connection.query(
    `UPDATE sadhu_streaks
     SET ${columns.lifePoints} = ${columns.lifePoints} - 1,
         updated_at = NOW()
     WHERE ${columns.owner} = ?
       AND ${columns.lifePoints} > 0`,
    [ownerId]
  );

  if (updateResult.affectedRows === 0) {
    throw new Error('Life Point kamu sudah habis.');
  }

  await connection.query(
    `UPDATE sadhu_life_point_usages
     SET status = 'used',
         is_used = 1,
         used_at = NOW(),
         decided_at = NOW(),
         updated_at = NOW()
     WHERE id = ?
       AND status = 'pending'`,
    [pendingUsage.id]
  );

  await insertLifePointLog(
    {
      userId,
      type: 'use',
      amount: -1,
      sessionId: Number(missedSessionId),
      note: 'Use Life Point for latest missed session',
    },
    connection
  );

  return getStreakSnapshotForUser(userId, connection);
};

const declineLifePoint = async (userId, missedSessionId, connection = db) => {
  await ensureSchema(connection);

  const pendingUsage = await getPendingUsageForUser(userId, connection, { lock: true });

  if (!pendingUsage || Number(pendingUsage.missed_session_id) !== Number(missedSessionId)) {
    throw new Error('Tidak ada keputusan Life Point yang aktif untuk sesi ini.');
  }

  const columns = await getStreakColumns(connection);
  const ownerId = await getStreakOwnerId(userId, columns.owner, connection);

  if (!ownerId) {
    throw new Error('Profil member tidak ditemukan.');
  }

  const [rows] = await connection.query(
    `SELECT ${columns.lifePoints} AS life_points_balance
     FROM sadhu_streaks
     WHERE ${columns.owner} = ?
     LIMIT 1
     FOR UPDATE`,
    [ownerId]
  );

  const currentBalance = Number(rows[0]?.life_points_balance || 0);

  if (currentBalance <= 0) {
    throw new Error('Life Point kamu sudah habis.');
  }

  await connection.query(
    `UPDATE sadhu_streaks
     SET ${columns.lifePoints} = 0,
         updated_at = NOW()
     WHERE ${columns.owner} = ?`,
    [ownerId]
  );

  await connection.query(
    `UPDATE sadhu_life_point_usages
     SET status = 'declined',
         expires_at = NOW(),
         decided_at = NOW(),
         updated_at = NOW()
     WHERE id = ?
       AND status = 'pending'`,
    [pendingUsage.id]
  );

  await insertLifePointLog(
    {
      userId,
      type: 'burn',
      amount: -currentBalance,
      sessionId: Number(missedSessionId),
      note: 'Declined latest Life Point usage and burned balance',
    },
    connection
  );

  return getStreakSnapshotForUser(userId, connection);
};

const updateAttendanceOverride = async ({ sessionId, recordId, status, adminUserId }, connection = db) => {
  await ensureSchema(connection);
  const columns = await getAttendanceColumns(connection);

  if (!columns.sessionIdFk || !columns.attendanceType || !columns.adminOverrideType || !columns.adminOverrideBy || !columns.adminOverrideAt) {
    throw new Error('Attendance override schema is not supported.');
  }

  const normalizedStatus = String(status || '').toLowerCase();

  if (!['on_time', 'late'].includes(normalizedStatus)) {
    throw new Error('Status override harus on_time atau late.');
  }

  const [records] = await connection.query(
    `SELECT id
     FROM attendance_records
     WHERE id = ?
       AND ${columns.sessionIdFk} = ?
     LIMIT 1`,
    [recordId, sessionId]
  );

  if (records.length === 0) {
    throw new Error('Attendance record tidak ditemukan.');
  }

  await connection.query(
    `UPDATE attendance_records
     SET ${columns.adminOverrideType} = ?,
         ${columns.adminOverrideBy} = ?,
         ${columns.adminOverrideAt} = NOW(),
         updated_at = NOW()
     WHERE id = ?`,
    [normalizedStatus, adminUserId, recordId]
  );
};

module.exports = {
  ensureSchema,
  recomputeStreakRowsFromClosedSessions,
  getLifePointEnabled,
  setLifePointEnabled,
  getLateStreakMode,
  setLateStreakMode,
  getSadhuStreakSettings,
  updateSadhuStreakSettings,
  getStreakColumns,
  getAttendanceColumns,
  getStreakSnapshotForUser,
  getPendingUsageForUser,
  processClosedSession,
  useLifePoint,
  declineLifePoint,
  updateAttendanceOverride,
  getTierForStreak,
  getStreakOwnerId,
};
