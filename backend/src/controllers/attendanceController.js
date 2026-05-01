const pool = require('../config/database');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { validateRequiredFields } = require('../utils/validators');
const servicePointsController = require('./servicePointsController');
const attendanceAnalyticsService = require('../services/attendanceAnalyticsService');
const sadhuStreakService = require('../services/sadhuStreakService');
const { env } = require('../config/env');
const { getActiveSessionConflictMessage } = require('../utils/attendanceSessions');
const logger = require('../utils/logger');
const MAX_PAGE_SIZE = 100;

const normalizePagination = (pageValue, limitValue, defaultLimit = 20) => {
  const page = Number.parseInt(String(pageValue || ''), 10);
  const limit = Number.parseInt(String(limitValue || ''), 10);
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  const safeLimit = Number.isInteger(limit) && limit > 0
    ? Math.min(limit, MAX_PAGE_SIZE)
    : defaultLimit;

  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  };
};

const ATTENDANCE_COLUMNS = {
  sessionType: 'session_type',
  sessionCode: 'session_code',
  createdBy: 'created_by',
  cutoffTime: 'cutoff_time',
  qrExpiresAt: 'qr_expires_at',
  closingNotes: 'closing_notes',
  activatedAt: 'activated_at',
  sessionIdFk: 'session_id',
  attendanceType: 'attendance_type',
  attendanceTypeUsesTiming: true,
  recordedAt: 'recorded_at',
  method: 'check_in_method',
  adminOverrideType: 'admin_override_type',
  adminOverrideBy: 'admin_override_by',
  adminOverrideAt: 'admin_override_at',
};

const getAttendanceColumns = async () => ATTENDANCE_COLUMNS;

const getActiveSessions = async (executor = pool, { lock = false } = {}) => {
  const lockClause = lock ? ' FOR UPDATE' : '';
  const [sessions] = await executor.query(
    `SELECT id, session_date, created_at
     FROM attendance_sessions
     WHERE status = 'active'
     ORDER BY created_at DESC${lockClause}`
  );

  return sessions;
};

const createQrToken = () => crypto.randomUUID().replace(/-/g, '');

const getBangkokNowParts = () => {
  const formatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date()).map((part) => [part.type, part.value])
  );

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}:${parts.second}`,
    dateTime: `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`,
  };
};

const normalizeTimeValue = (value) => {
  if (!value) {
    return null;
  }

  const raw = String(value).trim();
  const match = raw.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);

  if (!match) {
    return null;
  }

  return `${match[1]}:${match[2]}:${match[3] || '00'}`;
};

const determineAttendanceStatus = (columns, sessionDate, cutoffTime) => {
  const normalizedCutoff = normalizeTimeValue(cutoffTime);

  if (!normalizedCutoff) {
    return columns.attendanceTypeUsesTiming ? 'on_time' : 'present';
  }

  const now = getBangkokNowParts();

  if (now.date < sessionDate) {
    return columns.attendanceTypeUsesTiming ? 'on_time' : 'present';
  }

  if (now.date > sessionDate) {
    return 'late';
  }

  return now.time <= normalizedCutoff
    ? columns.attendanceTypeUsesTiming ? 'on_time' : 'present'
    : 'late';
};

const buildQrPayload = (sessionId, token) => {
  return `${env.apiUrl}/api/attendance/qr/${sessionId}?token=${token}`;
};

const getMemberAttendanceOwner = async (userId) => {
  const [memberProfiles] = await pool.query('SELECT id FROM member_profiles WHERE user_id = ? LIMIT 1', [userId]);
  return memberProfiles[0]?.id || userId;
};

const normalizeSessionTypeInput = (value) => {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/-/g, '_');

  if (normalized === 'worship') {
    return 'kebaktian';
  }

  if (normalized === 'holiday') {
    return 'libur';
  }

  return normalized;
};

const getAttendanceFinalizeRows = async (sessionId, columns, executor = pool) => {
  const attendanceTypeColumn = columns.attendanceType || 'attendance_type';
  const methodSelect = columns.method ? `ar.${columns.method} AS check_in_method` : `'manual' AS check_in_method`;
  const effectiveAttendanceSelect = columns.adminOverrideType
    ? `COALESCE(ar.${columns.adminOverrideType}, ar.${attendanceTypeColumn})`
    : `ar.${attendanceTypeColumn}`;

  const [rows] = await executor.query(
    `SELECT
        ar.member_id,
        ${effectiveAttendanceSelect} AS attendance_type,
        ${methodSelect},
        COALESCE(mp.user_id, ar.member_id) AS user_id
     FROM attendance_records ar
     LEFT JOIN member_profiles mp ON ar.member_id = mp.id
     WHERE ar.${columns.sessionIdFk || 'session_id'} = ?`,
    [sessionId]
  );

  return rows;
};

const getSingleActiveSession = async (executor = pool) => {
  const columns = await getAttendanceColumns(executor);
  const [sessions] = await executor.query(
    `SELECT id, ${columns.sessionCode} AS session_code, session_date, ${columns.sessionType} AS session_type, status, created_at, ${columns.createdBy} AS admin_id, ${columns.cutoffTime} AS cutoff_time, ${columns.qrExpiresAt} AS qr_expires_at
     FROM attendance_sessions
     WHERE status = 'active'
     ORDER BY created_at DESC
     LIMIT 2`
  );

  if (sessions.length > 1) {
    const error = new Error(`${getActiveSessionConflictMessage(sessions.length)} Admin must resolve this before attendance can continue safely.`);
    error.statusCode = 409;
    throw error;
  }

  return {
    columns,
    session: sessions[0] || null,
  };
};

const buildSessionPayload = async (session, columns, executor = pool) => {
  if (!session) {
    return null;
  }

  const [records] = await executor.query(
    `SELECT COUNT(*) as count FROM attendance_records WHERE ${columns.sessionIdFk || 'session_id'} = ?`,
    [session.id]
  );

  const qrData = buildQrPayload(session.id, session.session_code);
  const qrCode = await QRCode.toDataURL(qrData);

  return {
    ...session,
    total_members_attended: records[0].count,
    qr_code: qrCode,
  };
};

// Start a new attendance session
exports.startSession = async (req, res) => {
  const connection = await pool.getConnection();
  let transactionOpen = false;
  let released = false;
  try {
    const { session_date, session_type, notes, cutoff_time, end_time } = req.body;
    const { id: admin_id } = req.user;
    const columns = await getAttendanceColumns();
    const normalizedSessionType = normalizeSessionTypeInput(session_type);

    // Validate required fields
    const validation = validateRequiredFields(
      { session_date, session_type },
      ['session_date', 'session_type']
    );
    if (!validation.valid) {
      connection.release();
      released = true;
      return res.status(400).json({ success: false, message: validation.message });
    }

    const normalizedCutoffTime = normalizeTimeValue(cutoff_time);
    const normalizedEndTime = normalizeTimeValue(end_time);

    if (!normalizedCutoffTime) {
      connection.release();
      released = true;
      return res.status(400).json({
        success: false,
        message: 'Activity start time is required',
      });
    }

    if (end_time && !normalizedEndTime) {
      connection.release();
      released = true;
      return res.status(400).json({
        success: false,
        message: 'Invalid activity end time',
      });
    }

    if (normalizedEndTime && normalizedEndTime <= normalizedCutoffTime) {
      connection.release();
      released = true;
      return res.status(400).json({
        success: false,
        message: 'Activity end time must be after the start time',
      });
    }

    await connection.beginTransaction();
    transactionOpen = true;
    const existing = await getActiveSessions(connection, { lock: true });

    if (existing.length > 0) {
      await connection.rollback();
      transactionOpen = false;
      connection.release();
      released = true;
      return res.status(409).json({
        success: false,
        message: getActiveSessionConflictMessage(existing.length),
      });
    }

    // Create session
    const session_code = createQrToken();
    const insertFields = [columns.sessionCode, 'session_date', columns.sessionType, columns.createdBy, 'status', 'notes', 'created_at'];
    const insertValues = ['?', '?', '?', '?', "'active'", '?', 'NOW()'];
    const insertParams = [session_code, session_date, normalizedSessionType, admin_id, notes || null];

    if (columns.cutoffTime) {
      insertFields.push(columns.cutoffTime);
      insertValues.push('?');
      insertParams.push(normalizedCutoffTime);
    }

    if (columns.qrExpiresAt && normalizedEndTime) {
      insertFields.push(columns.qrExpiresAt);
      insertValues.push('?');
      insertParams.push(`${session_date} ${normalizedEndTime}`);
    }

    if (columns.activatedAt) {
      insertFields.push(columns.activatedAt);
      insertValues.push('NOW()');
    }

    const [result] = await connection.query(
      `INSERT INTO attendance_sessions (${insertFields.join(', ')})
       VALUES (${insertValues.join(', ')})`,
      insertParams
    );
    await connection.commit();
    transactionOpen = false;
    connection.release();
    released = true;

    // Generate QR code
    const qrData = buildQrPayload(result.insertId, session_code);
    const qrCode = await QRCode.toDataURL(qrData);

    res.status(201).json({
      success: true,
      message: 'Sesi absensi berhasil dimulai.',
      data: {
        session: {
          id: result.insertId,
          session_code,
          session_date,
          session_type: normalizedSessionType,
          cutoff_time: normalizedCutoffTime,
          qr_expires_at: normalizedEndTime ? `${session_date} ${normalizedEndTime}` : null,
          status: 'active',
          qr_code: qrCode,
          created_by: admin_id
        }
      }
    });
  } catch (error) {
    if (transactionOpen) {
      await connection.rollback();
    }
    if (!released) {
      connection.release();
    }
    logger.error('Start session error', error, { admin_id: req.user?.id });
    res.status(500).json({
      success: false,
      message: 'Gagal memulai sesi absensi.'
    });
  }
};

// Get active attendance session
exports.getActiveSession = async (req, res) => {
  try {
    const { columns, session } = await getSingleActiveSession();

    if (!session) {
      return res.status(200).json({
        success: true,
        message: 'Belum ada sesi absensi aktif.',
        data: {
          session: null,
        },
      });
    }

    const sessionPayload = await buildSessionPayload(session, columns);

    res.status(200).json({
      success: true,
      message: 'Sesi aktif berhasil diambil.',
      data: {
        session: sessionPayload
      }
    });
  } catch (error) {
    if (error?.statusCode === 409) {
      return res.status(409).json({
        success: false,
        message: error.message,
      });
    }

    logger.error('Get active session error', error, { user_id: req.user?.id });
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil sesi aktif.'
    });
  }
};

// Get all sessions (with pagination)
exports.getAllSessions = async (req, res) => {
  try {
    const { page, limit, offset } = normalizePagination(req.query.page, req.query.limit, 10);
    const columns = await getAttendanceColumns();
    const sessionJoinColumn = columns.sessionIdFk || 'session_id';

    const [sessions] = await pool.query(
      `SELECT s.*, COUNT(ar.id) as total_attended
       FROM attendance_sessions s
       LEFT JOIN attendance_records ar ON s.id = ar.${sessionJoinColumn}
       GROUP BY s.id
       ORDER BY s.session_date DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );

    const [countResult] = await pool.query(
      'SELECT COUNT(*) as total FROM attendance_sessions'
    );

    res.status(200).json({
      success: true,
      message: 'Daftar sesi berhasil diambil.',
      data: {
        sessions,
        pagination: {
          total: countResult[0].total,
          page,
          limit,
          pages: Math.ceil(countResult[0].total / limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get all sessions error', error, { user_id: req.user?.id });
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil daftar sesi.'
    });
  }
};

// Close attendance session
exports.closeSession = async (req, res) => {
    const connection = await pool.getConnection();
  let transactionOpen = false;
  let connectionReleased = false;
  try {
    const { session_id } = req.params;
    const { award_leader_points, leader_user_ids, notes } = req.body || {};
    const columns = await getAttendanceColumns(connection);
    const normalizedLeaderIds = Array.isArray(leader_user_ids)
      ? [...new Set(leader_user_ids.map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0))]
      : [];

    await connection.beginTransaction();
    transactionOpen = true;

    // Check if session exists and is active
    const [session] = await connection.query(
      'SELECT id, status, session_date FROM attendance_sessions WHERE id = ?',
      [session_id]
    );

    if (session.length === 0) {
      await connection.rollback();
      transactionOpen = false;
      connection.release();
      connectionReleased = true;
      return res.status(404).json({
        success: false,
        message: 'Sesi tidak ditemukan.'
      });
    }

    if (session[0].status !== 'active') {
      await connection.rollback();
      transactionOpen = false;
      connection.release();
      connectionReleased = true;
      return res.status(409).json({
        success: false,
        message: 'Hanya sesi aktif yang bisa ditutup.'
      });
    }

    if (award_leader_points && normalizedLeaderIds.length !== 3) {
      await connection.rollback();
      transactionOpen = false;
      connection.release();
      connectionReleased = true;
      return res.status(400).json({
        success: false,
        message: 'Pilih tepat 3 pemimpin sebelum mengirim service point pemimpin.'
      });
    }

    const attendanceRows = await getAttendanceFinalizeRows(Number(session_id), columns, connection);
    const attendedUserIds = new Set(
      attendanceRows
        .map((row) => Number(row.user_id))
        .filter((value) => Number.isInteger(value) && value > 0)
    );

    if (award_leader_points && normalizedLeaderIds.some((leaderUserId) => !attendedUserIds.has(leaderUserId))) {
      await connection.rollback();
      transactionOpen = false;
      connection.release();
      connectionReleased = true;
      return res.status(400).json({
        success: false,
        message: 'Point pemimpin hanya bisa diberikan ke user yang benar-benar tercatat hadir pada sesi ini.'
      });
    }

    // Close session
    const updateFields = ['status = ?', 'closed_at = NOW()'];
    const updateParams = ['closed'];

    updateFields.push(`${columns.closingNotes} = ?`);
    updateParams.push(notes || null);
    updateFields.push('closed_by = ?');
    updateParams.push(req.user.id);

    updateParams.push(session_id);

    await connection.query(
      `UPDATE attendance_sessions SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    );

    if (award_leader_points) {
      for (const leaderUserId of normalizedLeaderIds) {
        const result = await servicePointsController.earnPoints(leaderUserId, 1, 'Leadership service', {
          executor: connection,
          actorUserId: req.user.id,
          awardSessionId: Number(session_id),
        });
        if (!result?.success) {
          throw new Error(result?.error || `Gagal memberikan service point pemimpin untuk user ${leaderUserId}`);
        }
      }
    }

    await sadhuStreakService.processClosedSession(Number(session_id), session[0].session_date, connection);

    await connection.commit();
    transactionOpen = false;
    connection.release();
    connectionReleased = true;

    // Get final count
    const [records] = await pool.query(
      `SELECT COUNT(*) as count FROM attendance_records WHERE ${columns.sessionIdFk || 'session_id'} = ?`,
      [session_id]
    );

    res.status(200).json({
      success: true,
      message: 'Sesi absensi berhasil ditutup.',
      data: {
        session_id,
        total_members_attended: records[0].count,
        leader_points_awarded: award_leader_points ? normalizedLeaderIds.length : 0,
        warnings: []
      }
    });
  } catch (error) {
    if (transactionOpen) {
      await connection.rollback();
    }
    if (!connectionReleased) {
      connection.release();
    }
    logger.error('Close session error', error, { session_id: req.params?.session_id, admin_id: req.user?.id });
    res.status(500).json({
      success: false,
      message: 'Gagal menutup sesi absensi.'
    });
  }
};

// Record manual attendance
exports.recordManualAttendance = async (req, res) => {
  try {
    const { session_id, member_id, attendance_type } = req.body;
    const { id: admin_id } = req.user;
    const columns = await getAttendanceColumns();

    // Validate required fields
    const validation = validateRequiredFields(
      { session_id, member_id, attendance_type },
      ['session_id', 'member_id', 'attendance_type']
    );
    if (!validation.valid) {
      return res.status(400).json({ success: false, message: validation.message });
    }

    // Validate attendance_type
    const validTypes = ['present', 'absent', 'late'];
    if (!validTypes.includes(attendance_type)) {
      return res.status(400).json({
        success: false,
        message: 'attendance_type tidak valid. Gunakan: present, absent, atau late.'
      });
    }

    // Check if session exists and is active
    const [session] = await pool.query(
      `SELECT id, status, session_date, ${columns.cutoffTime} AS cutoff_time FROM attendance_sessions WHERE id = ?`,
      [session_id]
    );

    if (session.length === 0 || session[0].status !== 'active') {
      return res.status(404).json({
        success: false,
        message: 'Sesi aktif tidak ditemukan.'
      });
    }

    // Check if member exists
    const [member] = await pool.query(
      'SELECT id FROM users WHERE id = ? AND role = "member"',
      [member_id]
    );

    if (member.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Member tidak ditemukan.'
      });
    }

    const [memberProfiles] = await pool.query(
      'SELECT id FROM member_profiles WHERE user_id = ? LIMIT 1',
      [member_id]
    );
    const attendanceMemberId = memberProfiles[0]?.id || member_id;

    // Check if already recorded
    const [existing] = await pool.query(
      `SELECT id FROM attendance_records WHERE ${columns.sessionIdFk || 'session_id'} = ? AND member_id = ?`,
      [session_id, attendanceMemberId]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Absensi member untuk sesi ini sudah tercatat.'
      });
    }

    // Insert attendance record
    const attendanceTypeColumn = columns.attendanceType || 'attendance_type';
    const recordedAtColumn = columns.recordedAt || 'recorded_at';
    const methodColumn = columns.method || 'check_in_method';
    const normalizedAttendanceType =
      attendance_type === 'present'
        ? determineAttendanceStatus(columns, session[0]?.session_date || '', session[0]?.cutoff_time)
        : attendance_type;
    const [result] = await pool.query(
      `INSERT INTO attendance_records (${columns.sessionIdFk || 'session_id'}, member_id, ${attendanceTypeColumn}, ${methodColumn}, recorded_by, ${recordedAtColumn}, created_at)
       VALUES (?, ?, ?, 'manual', ?, NOW(), NOW())`,
      [session_id, attendanceMemberId, normalizedAttendanceType, admin_id]
    );

    res.status(201).json({
      success: true,
      message: 'Absensi manual berhasil dicatat.',
      data: {
        attendance: {
          id: result.insertId,
          session_id,
          member_id: attendanceMemberId,
          attendance_type: normalizedAttendanceType,
          recorded_by: admin_id,
          recorded_at: new Date()
        }
      }
    });
  } catch (error) {
    logger.error('Record manual attendance error', error, {
      admin_id: req.user?.id,
      session_id: req.body?.session_id,
      member_id: req.body?.member_id,
    });
    if (error?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Absensi member untuk sesi ini sudah tercatat.',
      });
    }
    res.status(500).json({
      success: false,
      message: 'Gagal mencatat absensi.'
    });
  }
};

// Record QR attendance
exports.recordQRAttendance = async (req, res) => {
  try {
    const { session_id } = req.params;
    const { qr_token } = req.body;
    const userId = req.user.id;
    const columns = await getAttendanceColumns();
    const memberId = await getMemberAttendanceOwner(userId);

    // Validate
    if (!session_id || !memberId || !qr_token) {
      return res.status(400).json({
        success: false,
        message: 'session_id dan qr_token wajib diisi.'
      });
    }

    // Check if session exists and is active
    const [session] = await pool.query(
      `SELECT id, status, session_date, ${columns.sessionCode} AS session_code, ${columns.cutoffTime} AS cutoff_time, ${columns.qrExpiresAt} AS qr_expires_at FROM attendance_sessions WHERE id = ?`,
      [session_id]
    );

    if (session.length === 0 || session[0].status !== 'active') {
      return res.status(404).json({
        success: false,
        message: 'Sesi aktif tidak ditemukan.'
      });
    }

    if (session[0].session_code !== qr_token) {
      return res.status(409).json({
        success: false,
        message: 'Kode QR sudah tidak valid. Silakan scan QR terbaru.'
      });
    }

    if (session[0].qr_expires_at) {
      const now = getBangkokNowParts().dateTime;
      const expiresAt = new Date(session[0].qr_expires_at);
      const expiresAtString = Number.isNaN(expiresAt.getTime())
        ? String(session[0].qr_expires_at).replace('T', ' ').slice(0, 19)
        : expiresAt.toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok', hour12: false }).replace(',', '');

      if (expiresAtString <= now) {
        return res.status(409).json({
          success: false,
          message: 'Waktu scan QR untuk sesi ini sudah berakhir.'
        });
      }
    }

    // Check if member exists
    const [member] = await pool.query('SELECT id FROM member_profiles WHERE id = ?', [memberId]);

    if (member.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Member tidak ditemukan.'
      });
    }

    // Check if already attended
    const [existing] = await pool.query(
      `SELECT id FROM attendance_records WHERE ${columns.sessionIdFk || 'session_id'} = ? AND member_id = ?`,
      [session_id, memberId]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Member sudah tercatat hadir pada sesi ini.'
      });
    }

    // Insert attendance record
    const attendanceTypeColumn = columns.attendanceType || 'attendance_type';
    const presentValue = determineAttendanceStatus(columns, session[0].session_date, session[0].cutoff_time);
    const methodColumn = columns.method || 'check_in_method';
    const recordedAtColumn = columns.recordedAt || 'recorded_at';
    const [result] = await pool.query(
      `INSERT INTO attendance_records (${columns.sessionIdFk || 'session_id'}, member_id, ${attendanceTypeColumn}, ${methodColumn}, recorded_by, ${recordedAtColumn}, created_at)
       VALUES (?, ?, ?, 'qr', ?, NOW(), NOW())`,
      [session_id, memberId, presentValue, userId]
    );

    res.status(201).json({
      success: true,
      message: 'Absensi QR berhasil dicatat.',
      data: {
        attendance: {
          id: result.insertId,
          session_id,
          member_id: memberId,
          attendance_type: presentValue,
          check_in_method: 'qr',
          recorded_at: new Date()
        }
      }
    });
  } catch (error) {
    logger.error('Record QR attendance error', error, {
      user_id: req.user?.id,
      session_id: req.params?.session_id,
    });
    if (error?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Member sudah tercatat hadir pada sesi ini.',
      });
    }
    res.status(500).json({
      success: false,
      message: 'Gagal mencatat absensi QR.'
    });
  }
};

// Get attendance records for a session
exports.getSessionAttendance = async (req, res) => {
  try {
    const { session_id } = req.params;
    const { page, limit, offset } = normalizePagination(req.query.page, req.query.limit, 20);
    const columns = await getAttendanceColumns();

    // Check if session exists
    const [session] = await pool.query(
      'SELECT id FROM attendance_sessions WHERE id = ?',
      [session_id]
    );

    if (session.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sesi tidak ditemukan.'
      });
    }

    if (!columns.sessionIdFk || !columns.attendanceType || !columns.recordedAt) {
      throw new Error('Attendance record schema is not supported');
    }

    const methodSelect = columns.method ? `ar.${columns.method} AS check_in_method` : `'manual' AS check_in_method`;
    const effectiveAttendanceSelect = columns.adminOverrideType
      ? `COALESCE(ar.${columns.adminOverrideType}, ar.${columns.attendanceType})`
      : `ar.${columns.attendanceType}`;

    // Get attendance records
    const [records] = await pool.query(
      `SELECT
          ar.id,
          ar.${columns.sessionIdFk} AS session_id,
          ar.member_id,
          u.id AS user_id,
          u.full_name,
          u.email,
          ${effectiveAttendanceSelect} AS attendance_type,
          ar.${columns.attendanceType} AS original_attendance_type,
          ${columns.adminOverrideType ? `ar.${columns.adminOverrideType}` : 'NULL'} AS admin_override_type,
          ${methodSelect},
          ar.${columns.recordedAt} AS recorded_at
       FROM attendance_records ar
       JOIN member_profiles mp ON ar.member_id = mp.id
       JOIN users u ON mp.user_id = u.id
       WHERE ar.${columns.sessionIdFk} = ?
       ORDER BY ar.${columns.recordedAt} DESC
       LIMIT ? OFFSET ?`,
      [session_id, limit, offset]
    );

    const [countResult] = await pool.query(
      `SELECT COUNT(*) as total FROM attendance_records WHERE ${columns.sessionIdFk} = ?`,
      [session_id]
    );

    res.status(200).json({
      success: true,
      message: 'Daftar absensi berhasil diambil.',
      data: {
        records,
        pagination: {
          total: countResult[0].total,
          page,
          limit,
          pages: Math.ceil(countResult[0].total / limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get session attendance error', error, {
      session_id: req.params?.session_id,
      user_id: req.user?.id,
    });
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil data absensi.'
    });
  }
};

exports.rotateActiveSessionQr = async (req, res) => {
  try {
    const { columns, session } = await getSingleActiveSession();

    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Belum ada sesi absensi aktif.',
      });
    }

    const rotatedSessionCode = createQrToken();
    await pool.query(
      `UPDATE attendance_sessions SET ${columns.sessionCode} = ? WHERE id = ?`,
      [rotatedSessionCode, session.id]
    );

    const sessionPayload = await buildSessionPayload(
      {
        ...session,
        session_code: rotatedSessionCode,
      },
      columns
    );

    res.status(200).json({
      success: true,
      message: 'QR sesi aktif berhasil dirotasi.',
      data: {
        session: sessionPayload,
      },
    });
  } catch (error) {
    if (error?.statusCode === 409) {
      return res.status(409).json({
        success: false,
        message: error.message,
      });
    }

    logger.error('Rotate active session QR error', error, { admin_id: req.user?.id });
    res.status(500).json({
      success: false,
      message: 'Gagal merotasi QR sesi aktif.',
    });
  }
};

// Cancel attendance session
exports.cancelSession = async (req, res) => {
  try {
    const { session_id } = req.params;
    const { notes } = req.body || {};
    const columns = await getAttendanceColumns();

    const [session] = await pool.query(
      'SELECT id, status FROM attendance_sessions WHERE id = ?',
      [session_id]
    );

    if (session.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sesi tidak ditemukan.'
      });
    }

    if (session[0].status !== 'active') {
      return res.status(409).json({
        success: false,
        message: 'Hanya sesi aktif yang bisa dibatalkan.'
      });
    }

    const updateFields = ['status = ?', 'closed_at = NOW()'];
    const updateParams = ['cancelled'];

    if (columns.closingNotes) {
      updateFields.push(`${columns.closingNotes} = ?`);
      updateParams.push(notes || 'Session cancelled by admin');
    }

    updateParams.push(session_id);

    await pool.query(
      `UPDATE attendance_sessions SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    );

    res.status(200).json({
      success: true,
      message: 'Sesi absensi berhasil dibatalkan.',
      data: {
        session_id: Number(session_id),
        status: 'cancelled'
      }
    });
  } catch (error) {
    logger.error('Cancel session error', error, { session_id: req.params?.session_id, admin_id: req.user?.id });
    res.status(500).json({
      success: false,
      message: 'Gagal membatalkan sesi absensi.'
    });
  }
};

// Delete a live attendance record
exports.deleteSessionAttendanceRecord = async (req, res) => {
  try {
    const { session_id, record_id } = req.params;
    const columns = await getAttendanceColumns();

    if (!columns.sessionIdFk) {
      throw new Error('Attendance record schema is not supported');
    }

    const [session] = await pool.query(
      'SELECT id, status FROM attendance_sessions WHERE id = ?',
      [session_id]
    );

    if (session.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sesi tidak ditemukan.'
      });
    }

    if (session[0].status !== 'active') {
      return res.status(409).json({
        success: false,
        message: 'Log attendance hanya bisa dihapus saat sesi masih aktif.',
      });
    }

    const [records] = await pool.query(
      `SELECT id, member_id FROM attendance_records WHERE id = ? AND ${columns.sessionIdFk} = ? LIMIT 1`,
      [record_id, session_id]
    );

    if (records.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Attendance record not found'
      });
    }

    await pool.query('DELETE FROM attendance_records WHERE id = ? LIMIT 1', [record_id]);

    const [countResult] = await pool.query(
      `SELECT COUNT(*) AS total FROM attendance_records WHERE ${columns.sessionIdFk} = ?`,
      [session_id]
    );

    res.status(200).json({
      success: true,
      message: 'Data absensi berhasil dihapus.',
      data: {
        deleted_record_id: Number(record_id),
        session_id: Number(session_id),
        remaining_total: countResult[0].total
      }
    });
  } catch (error) {
    logger.error('Delete session attendance record error', error, {
      session_id: req.params?.session_id,
      record_id: req.params?.record_id,
      admin_id: req.user?.id,
    });
    res.status(500).json({
      success: false,
      message: 'Gagal menghapus data absensi.'
    });
  }
};

// Get member attendance history
exports.getMemberAttendanceHistory = async (req, res) => {
  try {
    const columns = await getAttendanceColumns();
    const member_id = await getMemberAttendanceOwner(req.user.id);
    const { month, year } = req.query;
    const { page, limit, offset } = normalizePagination(req.query.page, req.query.limit, 20);

    if (!columns.sessionIdFk || !columns.attendanceType || !columns.recordedAt || !columns.sessionType) {
      throw new Error('Attendance schema is not supported by current controller');
    }

    const effectiveAttendanceSelect = columns.adminOverrideType
      ? `COALESCE(ar.${columns.adminOverrideType}, ar.${columns.attendanceType})`
      : `ar.${columns.attendanceType}`;

    let query = `
      SELECT
        ar.id,
        s.session_date,
        s.${columns.sessionType} AS session_type,
        ${effectiveAttendanceSelect} AS attendance_type,
        ar.${columns.recordedAt} AS recorded_at
      FROM attendance_records ar
      JOIN attendance_sessions s ON ar.${columns.sessionIdFk} = s.id
      WHERE ar.member_id = ?
        AND s.status = 'closed'
    `;
    let params = [member_id];

    // Filter by month/year if provided
    if (month && year) {
      query += ` AND MONTH(s.session_date) = ? AND YEAR(s.session_date) = ?`;
      params.push(month, year);
    }

    query += ` ORDER BY ar.${columns.recordedAt} DESC, s.session_date DESC, ar.id DESC LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const [records] = await pool.query(query, params);

    // Count total
    let countQuery = `
      SELECT COUNT(*) as total FROM attendance_records ar
      JOIN attendance_sessions s ON ar.${columns.sessionIdFk} = s.id
      WHERE ar.member_id = ?
        AND s.status = 'closed'
    `;
    let countParams = [member_id];

    if (month && year) {
      countQuery += ` AND MONTH(s.session_date) = ? AND YEAR(s.session_date) = ?`;
      countParams.push(month, year);
    }

    const [countResult] = await pool.query(countQuery, countParams);

    res.status(200).json({
      success: true,
      message: 'Riwayat absensi berhasil diambil.',
      data: {
        records,
        pagination: {
          total: countResult[0].total,
          page,
          limit,
          pages: Math.ceil(countResult[0].total / limit)
        }
      }
    });
  } catch (error) {
    logger.error('Get member attendance history error', error, { user_id: req.user?.id });
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil riwayat absensi.'
    });
  }
};

exports.overrideAttendanceStatus = async (req, res) => {
  try {
    const { session_id, record_id } = req.params;
    const { attendance_type } = req.body || {};

    const [sessions] = await pool.query(
      'SELECT id, status FROM attendance_sessions WHERE id = ? LIMIT 1',
      [session_id]
    );

    if (sessions.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Sesi tidak ditemukan.',
      });
    }

    if (sessions[0].status !== 'active') {
      return res.status(409).json({
        success: false,
        message: 'Attendance status hanya bisa diubah saat sesi masih aktif.',
      });
    }

    await sadhuStreakService.updateAttendanceOverride({
      sessionId: Number(session_id),
      recordId: Number(record_id),
      status: attendance_type,
      adminUserId: req.user.id,
    });

    res.status(200).json({
      success: true,
      message: 'Attendance status berhasil diubah.',
      data: {
        session_id: Number(session_id),
        record_id: Number(record_id),
        attendance_type,
      },
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message || 'Gagal mengubah status absensi.',
    });
  }
};

exports.getAttendanceAnalyticsOverview = async (req, res) => {
  try {
    const overview = await attendanceAnalyticsService.getOverview(req.query);

    res.status(200).json({
      success: true,
      message: 'Ringkasan analitik absensi berhasil diambil.',
      data: overview,
    });
  } catch (error) {
    logger.error('Get attendance analytics overview error', error, { admin_id: req.user?.id });
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode && error.statusCode < 500 ? error.message : 'Gagal mengambil ringkasan analitik absensi.',
    });
  }
};

const sendAttendanceAnalyticsSlice = async (req, res, sliceKey, successMessage) => {
  try {
    const overview = await attendanceAnalyticsService.getOverview(req.query);

    res.status(200).json({
      success: true,
      message: successMessage,
      data: overview?.[sliceKey] ?? null,
      filters: overview?.filters ?? null,
    });
  } catch (error) {
    logger.error(`Get attendance analytics ${sliceKey} error`, error, { admin_id: req.user?.id });
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode && error.statusCode < 500 ? error.message : 'Gagal mengambil data analitik absensi.',
    });
  }
};

exports.getAttendanceAnalyticsSummary = async (req, res) =>
  sendAttendanceAnalyticsSlice(req, res, 'summary', 'Ringkasan analitik absensi berhasil diambil.');

exports.getAttendanceAnalyticsTrend = async (req, res) =>
  sendAttendanceAnalyticsSlice(req, res, 'trend', 'Tren analitik absensi berhasil diambil.');

exports.getAttendanceAnalyticsArrivalDistribution = async (req, res) =>
  sendAttendanceAnalyticsSlice(req, res, 'arrival_distribution', 'Distribusi kedatangan absensi berhasil diambil.');

exports.getAttendanceAnalyticsOnTimeRate = async (req, res) =>
  sendAttendanceAnalyticsSlice(req, res, 'on_time_breakdown', 'Analitik ketepatan waktu absensi berhasil diambil.');

exports.getAttendanceAnalyticsTopMembers = async (req, res) =>
  sendAttendanceAnalyticsSlice(req, res, 'top_members', 'Daftar member teratas absensi berhasil diambil.');

exports.getAttendanceAnalyticsInsights = async (req, res) =>
  sendAttendanceAnalyticsSlice(req, res, 'insights', 'Insight analitik absensi berhasil diambil.');
