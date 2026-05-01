const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const pool = require('../config/database');
const { validateBirthDate, validateEmail, validatePassword, validateRequiredFields } = require('../utils/validators');
const { buildMemberCode } = require('../utils/memberCode');
const { canAccessUserResource } = require('../utils/authorization');
const {
  buildDisplayNameFromEmail,
  buildGeneratedPassword,
  buildPlaceholderEmail,
  ensureValidNormalizedPhone,
  generateUniqueUsername,
} = require('../utils/userIdentity');
const { recordAdminAudit } = require('../services/adminAuditService');
const logger = require('../utils/logger');

const uploadsRoot = path.join(__dirname, '../../public');
const EXPORT_TABLE_ROW_WARNING_THRESHOLD = 50000;
const EXPORT_MAX_TOTAL_ROWS = 250000;

const removeUploadedFile = (filePath) => {
  if (!filePath) {
    return;
  }

  const normalizedPath = filePath.startsWith('/')
    ? path.join(uploadsRoot, filePath.replace(/^\/+/, ''))
    : filePath;

  if (fs.existsSync(normalizedPath)) {
    fs.unlinkSync(normalizedPath);
  }
};

const MEMBER_PROFILE_COLUMNS = {
  memberCode: 'member_code',
  joinedDate: 'join_date',
  photoUrl: 'photo_url',
  dateOfBirth: 'date_of_birth',
};

const getUserProfileById = async (userId, options = {}) => {
  const { includeBirthDate = false } = options;
  const selectParts = [
    'u.id',
    'u.email',
    'u.full_name',
    'u.phone',
    'u.role',
    'u.is_donor',
    'u.status',
    'u.last_login_at',
    'u.created_at',
  ];

  selectParts.push(`mp.${MEMBER_PROFILE_COLUMNS.memberCode} AS member_id`);
  selectParts.push(`mp.${MEMBER_PROFILE_COLUMNS.joinedDate} AS joined_date`);
  selectParts.push(`mp.${MEMBER_PROFILE_COLUMNS.photoUrl} AS profile_picture`);
  if (includeBirthDate) {
    selectParts.push(`mp.${MEMBER_PROFILE_COLUMNS.dateOfBirth} AS date_of_birth`);
  }

  const [users] = await pool.query(
    `SELECT ${selectParts.join(', ')}
     FROM users u
     LEFT JOIN member_profiles mp ON mp.user_id = u.id
     WHERE u.id = ?`,
    [userId]
  );

  return users[0] || null;
};

const ensureMemberPhotoColumn = async () => MEMBER_PROFILE_COLUMNS.photoUrl;

const findUserByPhone = async (phone, connection = pool) => {
  if (!phone) {
    return null;
  }

  const [rows] = await connection.query('SELECT id FROM users WHERE phone = ? LIMIT 1', [phone]);
  return rows[0] || null;
};

const getUserWithPasswordById = async (userId) => {
  const [rows] = await pool.query(
    'SELECT id, email, full_name, role, status, password FROM users WHERE id = ? LIMIT 1',
    [userId]
  );

  return rows[0] || null;
};

const confirmAdminPassword = async (userId, password) => {
  if (typeof password !== 'string' || !password.trim()) {
    return { error: 'Password admin wajib diisi.' };
  }

  const user = await getUserWithPasswordById(userId);
  if (!user) {
    return { error: 'User admin tidak ditemukan.' };
  }

  if (user.role !== 'admin') {
    return { error: 'Hanya admin yang boleh menjalankan aksi ini.' };
  }

  if (user.status !== 'active') {
    return { error: 'Akun admin tidak aktif.' };
  }

  const isValidPassword = await bcrypt.compare(password, user.password);
  if (!isValidPassword) {
    return { error: 'Password admin salah.' };
  }

  return { user };
};

const RESET_TABLE_CANDIDATES = [
  'announcements',
  'attendance_records',
  'attendance_sessions',
  'donations',
  'donor_audit_logs',
  'donor_donation_submissions',
  'donor_reminder_settings',
  'donor_status_requests',
  'event_registrations',
  'event_reviews',
  'events',
  'gallery',
  'sadhu_life_point_logs',
  'sadhu_life_point_usages',
  'service_point_records',
  'service_point_requests',
  'service_points',
  'sadhu_streaks',
  'user_notifications',
];

const getExistingTables = async () => {
  const [rows] = await pool.query('SHOW TABLES');
  return rows.map((row) => Object.values(row)[0]).filter(Boolean);
};

const quoteIdentifier = (value) => `\`${String(value).replace(/`/g, '``')}\``;

const buildExportPayload = async () => {
  const tableNames = await getExistingTables();
  const exportData = {};
  const tableWarnings = [];
  let totalRows = 0;

  for (const tableName of tableNames) {
    const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM ${quoteIdentifier(tableName)}`);
    const rowCount = Number(countRows[0]?.total || 0);
    totalRows += rowCount;

    if (rowCount > EXPORT_TABLE_ROW_WARNING_THRESHOLD) {
      tableWarnings.push(`${tableName}: ${rowCount} rows`);
    }
  }

  if (totalRows > EXPORT_MAX_TOTAL_ROWS) {
    const error = new Error(
      `Export diblokir karena ukuran data terlalu besar (${totalRows} rows). Gunakan backup database di level infrastruktur untuk dataset besar.`
    );
    error.statusCode = 413;
    throw error;
  }

  for (const tableName of tableNames) {
    const [rows] = await pool.query(`SELECT * FROM ${quoteIdentifier(tableName)}`);
    exportData[tableName] = rows;
  }

  return {
    exported_at: new Date().toISOString(),
    application: 'ptijs',
    table_count: tableNames.length,
    total_rows: totalRows,
    warnings: tableWarnings,
    tables: exportData,
  };
};

const formatBirthdayLabel = (month, day) => {
  const referenceDate = new Date(Date.UTC(2000, month - 1, day));
  return new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(referenceDate);
};

const getNextBirthdayDate = (month, day, today) => {
  let year = today.getUTCFullYear();
  let candidate = new Date(Date.UTC(year, month - 1, day));

  if (candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day) {
    candidate = new Date(Date.UTC(year, 2, 1));
  }

  if (candidate.getTime() < today.getTime()) {
    year += 1;
    candidate = new Date(Date.UTC(year, month - 1, day));

    if (candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day) {
      candidate = new Date(Date.UTC(year, 2, 1));
    }
  }

  return candidate;
};

const differenceInDays = (leftDate, rightDate) => {
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  return Math.round((leftDate.getTime() - rightDate.getTime()) / MS_PER_DAY);
};

/**
 * Get all users (admin only)
 */
const getAllUsers = async (req, res) => {
  try {
    const { search, role, status } = req.query;
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 100);
    const offset = (page - 1) * limit;

    let query = 'SELECT id, email, full_name, phone, role, is_donor, status, last_login_at, created_at FROM users WHERE 1=1';
    let countQuery = 'SELECT COUNT(*) AS total FROM users WHERE 1=1';
    const params = [];
    const countParams = [];

    // Add search filter
    if (search) {
      query += ' AND (full_name LIKE ? OR email LIKE ? OR phone LIKE ?)';
      countQuery += ' AND (full_name LIKE ? OR email LIKE ? OR phone LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
      countParams.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    // Add role filter
    if (role) {
      query += ' AND role = ?';
      countQuery += ' AND role = ?';
      params.push(role);
      countParams.push(role);
    }

    // Add status filter
    if (status) {
      query += ' AND status = ?';
      countQuery += ' AND status = ?';
      params.push(status);
      countParams.push(status);
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const [users] = await pool.query(query, params);
    const [countRows] = await pool.query(countQuery, countParams);
    const total = Number(countRows[0]?.total || 0);

    res.status(200).json({
      success: true,
      message: 'Users retrieved successfully',
      data: {
        page,
        limit,
        count: users.length,
        total,
        pages: Math.ceil(total / limit) || 1,
        users,
      },
    });
  } catch (error) {
    logger.error('Get all users error', error, { admin_id: req.user?.id });
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Get user by ID
 */
const getUserById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!canAccessUserResource(req.user, id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this user' });
    }

    const user = await getUserProfileById(id, {
      includeBirthDate: Number(req.user?.id) === Number(id),
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({
      success: true,
      message: 'User retrieved successfully',
      data: { user },
    });
  } catch (error) {
    logger.error('Get user by ID error', error, { requester_id: req.user?.id, target_user_id: req.params?.id });
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Create new user (admin only)
 */
const createUser = async (req, res) => {
  try {
    const {
      email,
      username,
      password,
      full_name,
      phone,
      date_of_birth,
      role = 'member',
      is_donor = false,
      allow_minimal_identity = false,
    } = req.body;

    const useMinimalIdentity = allow_minimal_identity === true || allow_minimal_identity === 1 || allow_minimal_identity === 'true';
    const trimmedEmail = typeof email === 'string' ? email.trim() : '';
    const trimmedName = typeof full_name === 'string' ? full_name.trim() : '';
    const finalEmail = trimmedEmail || (useMinimalIdentity && trimmedName ? buildPlaceholderEmail(trimmedName) : '');
    const finalName = trimmedName || (useMinimalIdentity && trimmedEmail ? buildDisplayNameFromEmail(trimmedEmail) : '');
    const finalPassword = typeof password === 'string' && password.trim() ? password.trim() : useMinimalIdentity ? buildGeneratedPassword() : '';

    // Validate required fields
    const validation = validateRequiredFields(
      { email: finalEmail, password: finalPassword, full_name: finalName },
      ['email', 'password', 'full_name']
    );
    if (!validation.valid) {
      return res.status(400).json({ success: false, message: validation.message });
    }

    // Validate email format
    if (!validateEmail(finalEmail)) {
      return res.status(400).json({ success: false, message: 'Invalid email format' });
    }

    const phoneResult = ensureValidNormalizedPhone(phone);
    if (phoneResult.error) {
      return res.status(400).json({ success: false, message: phoneResult.error });
    }

    const birthDateValidation = validateBirthDate(date_of_birth, {
      required: role === 'member' && !useMinimalIdentity,
    });
    if (!birthDateValidation.valid) {
      return res.status(400).json({ success: false, message: birthDateValidation.message });
    }

    // Validate password
    const passwordValidation = validatePassword(finalPassword);
    if (!passwordValidation.valid) {
      return res.status(400).json({ success: false, message: passwordValidation.message });
    }

    // Check if email exists
    const [existingUser] = await pool.query(
      'SELECT id FROM users WHERE email = ?',
      [finalEmail]
    );

    if (existingUser.length > 0) {
      return res.status(409).json({ success: false, message: 'Email already exists' });
    }

    if (phoneResult.value) {
      const existingPhoneUser = await findUserByPhone(phoneResult.value);
      if (existingPhoneUser) {
        return res.status(409).json({ success: false, message: 'Nomor telepon sudah digunakan anggota lain' });
      }
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(finalPassword, 10);
    const generatedUsername = await generateUniqueUsername(pool, {
      username,
      fullName: finalName,
      email: finalEmail,
    });

    // Insert user
    const [result] = await pool.query(
      'INSERT INTO users (email, username, password, full_name, phone, role, is_donor, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())',
      [finalEmail, generatedUsername, hashedPassword, finalName, phoneResult.value, role, is_donor ? 1 : 0, 'active']
    );

    // If member, create profile
    if (role === 'member') {
      const memberId = buildMemberCode(result.insertId);
      const profileFields = ['user_id', 'sadhu_level', 'created_at'];
      const profileValues = ['?', '0', 'NOW()'];
      const profileParams = [result.insertId];

      profileFields.push(MEMBER_PROFILE_COLUMNS.memberCode);
      profileValues.push('?');
      profileParams.push(memberId);

      profileFields.push(MEMBER_PROFILE_COLUMNS.joinedDate);
      profileValues.push('NOW()');

      profileFields.push(MEMBER_PROFILE_COLUMNS.dateOfBirth);
      profileValues.push('?');
      profileParams.push(birthDateValidation.normalized);

      await pool.query(
        `INSERT INTO member_profiles (${profileFields.join(', ')}) VALUES (${profileValues.join(', ')})`,
        profileParams
      );
    }

    await recordAdminAudit(req, {
      action: 'user.create',
      entity_type: 'user',
      entity_id: result.insertId,
      metadata: {
        role,
        is_donor: Boolean(is_donor),
        minimal_identity: useMinimalIdentity,
        email_generated: useMinimalIdentity ? !trimmedEmail : false,
        password_generated: useMinimalIdentity ? !password : false,
      },
    });

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      data: {
        user: {
          id: result.insertId,
          email: finalEmail,
          full_name: finalName,
          phone: phoneResult.value,
          role,
          is_donor: Boolean(is_donor),
          generated_credentials: useMinimalIdentity
            ? {
                email_was_generated: !trimmedEmail,
                password_was_generated: !password,
              }
            : null,
        },
      },
    });
  } catch (error) {
    logger.error('Create user error', error, { admin_id: req.user?.id, role: req.body?.role });
    if (error?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Email, username, atau nomor telepon sudah digunakan' });
    }
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Update user (admin or own profile)
 */
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { full_name, phone, password, is_donor } = req.body;

    // Check authorization (admin or own profile)
    if (!canAccessUserResource(req.user, id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this user' });
    }

    // Get user first
    const [users] = await pool.query(
      'SELECT id, email, role, status, is_donor FROM users WHERE id = ?',
      [id]
    );

    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Build update query
    let updateQuery = 'UPDATE users SET ';
    const updateParams = [];

    if (typeof full_name === 'string') {
      updateQuery += 'full_name = ?, ';
      updateParams.push(full_name);
    }

    if (typeof phone === 'string') {
      const phoneResult = ensureValidNormalizedPhone(phone);
      if (phoneResult.error) {
        return res.status(400).json({ success: false, message: phoneResult.error });
      }

      if (phoneResult.value) {
        const existingPhoneUser = await findUserByPhone(phoneResult.value);
        if (existingPhoneUser && Number(existingPhoneUser.id) !== Number(id)) {
          return res.status(409).json({ success: false, message: 'Nomor telepon sudah digunakan anggota lain' });
        }
      }

      updateQuery += 'phone = ?, ';
      updateParams.push(phoneResult.value);
    }

    if (req.user.role === 'admin' && typeof is_donor !== 'undefined') {
      updateQuery += 'is_donor = ?, ';
      updateParams.push(
        is_donor === true || is_donor === 1 || is_donor === '1' || is_donor === 'true' ? 1 : 0
      );
    }

    if (password && req.user.role !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Gunakan menu ganti password yang membutuhkan password saat ini.',
      });
    }

    if (password) {
      const passwordValidation = validatePassword(password);
      if (!passwordValidation.valid) {
        return res.status(400).json({ success: false, message: passwordValidation.message });
      }
      const hashedPassword = await bcrypt.hash(password, 10);
      updateQuery += 'password = ?, ';
      updateParams.push(hashedPassword);
    }

    // Add updated_at
    updateQuery += 'updated_at = NOW() WHERE id = ?';
    updateParams.push(id);

    // Execute update
    await pool.query(updateQuery, updateParams);

    const updatedUser = await getUserProfileById(id, {
      includeBirthDate: Number(req.user?.id) === Number(id),
    });

    await recordAdminAudit(req, {
      action: req.user.role === 'admin' ? 'user.update' : 'profile.update',
      entity_type: 'user',
      entity_id: id,
      metadata: {
        changed_fields: {
          full_name: typeof full_name === 'string',
          phone: typeof phone === 'string',
          password: Boolean(password),
          is_donor: req.user.role === 'admin' && typeof is_donor !== 'undefined',
        },
        target_role: users[0].role,
        previous_status: users[0].status,
      },
    });

    res.status(200).json({
      success: true,
      message: 'User updated successfully',
      data: {
        user: updatedUser,
      },
    });
  } catch (error) {
    logger.error('Update user error', error, { requester_id: req.user?.id, target_user_id: req.params?.id });
    if (error?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Nomor telepon sudah digunakan anggota lain' });
    }
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Deactivate user (soft delete via status)
 */
const deactivateUser = async (req, res) => {
  try {
    const { id } = req.params;

    // Check authorization (admin only)
    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only admins can deactivate users' });
    }

    // Check user exists
    const [users] = await pool.query('SELECT id FROM users WHERE id = ?', [id]);

    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Update status to inactive
    await pool.query(
      'UPDATE users SET status = ?, updated_at = NOW() WHERE id = ?',
      ['inactive', id]
    );

    await recordAdminAudit(req, {
      action: 'user.deactivate',
      entity_type: 'user',
      entity_id: id,
    });

    res.status(200).json({
      success: true,
      message: 'User deactivated successfully',
    });
  } catch (error) {
    logger.error('Deactivate user error', error, { admin_id: req.user?.id, target_user_id: req.params?.id });
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Get profile of current logged-in user
 */
const getMyProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    const user = await getUserProfileById(userId, { includeBirthDate: true });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({
      success: true,
      message: 'Profile retrieved successfully',
      data: { user },
    });
  } catch (error) {
    logger.error('Get my profile error', error, { user_id: req.user?.id });
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const getMyMemberSummary = async (req, res) => {
  try {
    const userId = Number(req.user?.id);
    const user = await getUserProfileById(userId, { includeBirthDate: true });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const [memberProfiles] = await pool.query('SELECT id FROM member_profiles WHERE user_id = ? LIMIT 1', [userId]);
    const memberId = memberProfiles[0]?.id || null;

    if (!memberId) {
      return res.status(200).json({
        success: true,
        message: 'Ringkasan member berhasil diambil.',
        data: {
          profile: user,
          membership: { member_profile_id: null },
          attendance: { total: 0, on_time: 0, late: 0, last: null, recent: [] },
          streak: { current_streak: 0, longest_streak: 0, last_attendance_date: null, life_points_balance: 0 },
          service_points: { total_earned: 0, total_spent: 0, balance: 0 },
          events: { total_registered: 0, upcoming_registered: 0, upcoming: [] },
          donations: { total_amount: 0, total_count: 0, latest: null },
          notifications: { unread_count: 0 },
        },
      });
    }

    const [attendanceRows] = await pool.query(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN COALESCE(ar.admin_override_type, ar.attendance_type) IN ('on_time', 'present') THEN 1 ELSE 0 END) AS on_time,
         SUM(CASE WHEN COALESCE(ar.admin_override_type, ar.attendance_type) = 'late' THEN 1 ELSE 0 END) AS late,
         MAX(s.session_date) AS last_attendance_date
       FROM attendance_records ar
       JOIN attendance_sessions s ON ar.session_id = s.id
       WHERE ar.member_id = ? AND s.status = 'closed'`,
      [memberId]
    );

    const [recentAttendance] = await pool.query(
      `SELECT ar.id, s.session_date, s.session_type,
              COALESCE(ar.admin_override_type, ar.attendance_type) AS attendance_type,
              ar.recorded_at
       FROM attendance_records ar
       JOIN attendance_sessions s ON ar.session_id = s.id
       WHERE ar.member_id = ? AND s.status = 'closed'
       ORDER BY ar.recorded_at DESC, s.session_date DESC, ar.id DESC
       LIMIT 5`,
      [memberId]
    );

    const [streakRows] = await pool.query(
      `SELECT current_streak, longest_streak, last_attendance_date, life_points_balance
       FROM sadhu_streaks
       WHERE member_id = ?
       LIMIT 1`,
      [memberId]
    );

    const [pointRows] = await pool.query(
      `SELECT total_earned, total_spent, balance
       FROM service_points
       WHERE member_id = ?
       LIMIT 1`,
      [memberId]
    );

    const [eventSummaryRows] = await pool.query(
      `SELECT
         COUNT(*) AS total_registered,
         SUM(CASE WHEN e.date >= CURDATE() AND e.status = 'published' THEN 1 ELSE 0 END) AS upcoming_registered
       FROM event_registrations er
       JOIN events e ON er.event_id = e.id
       WHERE er.member_id = ?`,
      [memberId]
    );

    const [upcomingEvents] = await pool.query(
      `SELECT e.id, e.title, e.date, e.start_time, e.end_time, e.location_name AS location, e.category, er.registration_status
       FROM event_registrations er
       JOIN events e ON er.event_id = e.id
       WHERE er.member_id = ? AND e.status = 'published' AND e.date >= CURDATE()
       ORDER BY e.date ASC, e.start_time ASC
       LIMIT 3`,
      [memberId]
    );

    const [donationRows] = await pool.query(
      `SELECT COUNT(*) AS total_count, COALESCE(SUM(amount), 0) AS total_amount, MAX(donation_date) AS latest_donation_date
       FROM donations
       WHERE user_id = ?`,
      [userId]
    );

    const [notificationRows] = await pool.query(
      `SELECT COUNT(*) AS unread_count
       FROM user_notifications
       WHERE user_id = ? AND read_at IS NULL`,
      [userId]
    );

    const attendance = attendanceRows[0] || {};
    const streak = streakRows[0] || {};
    const points = pointRows[0] || {};
    const eventSummary = eventSummaryRows[0] || {};
    const donations = donationRows[0] || {};

    return res.status(200).json({
      success: true,
      message: 'Ringkasan member berhasil diambil.',
      data: {
        profile: user,
        membership: {
          member_profile_id: memberId,
          member_code: user.member_id,
          joined_date: user.joined_date,
          status: user.status,
        },
        attendance: {
          total: Number(attendance.total || 0),
          on_time: Number(attendance.on_time || 0),
          late: Number(attendance.late || 0),
          last: attendance.last_attendance_date || null,
          recent: recentAttendance,
        },
        streak: {
          current_streak: Number(streak.current_streak || 0),
          longest_streak: Number(streak.longest_streak || 0),
          last_attendance_date: streak.last_attendance_date || null,
          life_points_balance: Number(streak.life_points_balance || 0),
        },
        service_points: {
          total_earned: Number(points.total_earned || 0),
          total_spent: Number(points.total_spent || 0),
          balance: Number(points.balance || 0),
        },
        events: {
          total_registered: Number(eventSummary.total_registered || 0),
          upcoming_registered: Number(eventSummary.upcoming_registered || 0),
          upcoming: upcomingEvents,
        },
        donations: {
          total_amount: Number(donations.total_amount || 0),
          total_count: Number(donations.total_count || 0),
          latest: donations.latest_donation_date || null,
        },
        notifications: {
          unread_count: Number(notificationRows[0]?.unread_count || 0),
        },
      },
    });
  } catch (error) {
    logger.error('Get my member summary error', error, { user_id: req.user?.id });
    return res.status(500).json({ success: false, message: 'Gagal mengambil ringkasan member.' });
  }
};

const updateMyPassword = async (req, res) => {
  try {
    const userId = Number(req.user?.id);
    const currentPassword = typeof req.body?.current_password === 'string' ? req.body.current_password : '';
    const newPassword = typeof req.body?.new_password === 'string' ? req.body.new_password : '';

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Password saat ini dan password baru wajib diisi.' });
    }

    const passwordValidation = validatePassword(newPassword);
    if (!passwordValidation.valid) {
      return res.status(400).json({ success: false, message: passwordValidation.message });
    }

    const [rows] = await pool.query('SELECT id, password FROM users WHERE id = ? LIMIT 1', [userId]);
    const user = rows[0];
    if (!user) {
      return res.status(404).json({ success: false, message: 'User tidak ditemukan.' });
    }

    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
    if (!isCurrentPasswordValid) {
      await recordAdminAudit(req, {
        action: 'password.update',
        entity_type: 'user',
        entity_id: userId,
        status: 'denied',
        metadata: {
          reason: 'invalid_current_password',
        },
      });
      return res.status(403).json({ success: false, message: 'Password saat ini salah.' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password = ?, updated_at = NOW() WHERE id = ?', [hashedPassword, userId]);

    await recordAdminAudit(req, {
      action: 'password.update',
      entity_type: 'user',
      entity_id: userId,
    });

    return res.status(200).json({
      success: true,
      message: 'Password berhasil diperbarui.',
    });
  } catch (error) {
    logger.error('Update my password error', error, { user_id: req.user?.id });
    return res.status(500).json({ success: false, message: 'Gagal memperbarui password.' });
  }
};

/**
 * Reactivate user (soft restore via status)
 */
const activateUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only admins can activate users' });
    }

    const [users] = await pool.query('SELECT id FROM users WHERE id = ?', [id]);

    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    await pool.query(
      'UPDATE users SET status = ?, updated_at = NOW() WHERE id = ?',
      ['active', id]
    );

    await recordAdminAudit(req, {
      action: 'user.activate',
      entity_type: 'user',
      entity_id: id,
    });

    res.status(200).json({
      success: true,
      message: 'User activated successfully',
    });
  } catch (error) {
    logger.error('Activate user error', error, { admin_id: req.user?.id, target_user_id: req.params?.id });
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Upload or replace profile picture
 */
const uploadProfilePicture = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.id !== parseInt(id, 10) && req.user.role !== 'admin') {
      if (req.file) {
        removeUploadedFile(req.file.path);
      }
      return res.status(403).json({ success: false, message: 'Not authorized to update this user' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'File foto profil wajib diunggah.' });
    }

    const user = await getUserProfileById(id, {
      includeBirthDate: Number(req.user?.id) === Number(id),
    });
    if (!user) {
      removeUploadedFile(req.file.path);
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const photoColumn = await ensureMemberPhotoColumn();
    const pictureUrl = `/uploads/profile-pictures/${req.file.filename}`;

    const [memberProfiles] = await pool.query(
      `SELECT id, ${photoColumn} AS profile_picture FROM member_profiles WHERE user_id = ? LIMIT 1`,
      [id]
    );

    if (memberProfiles.length === 0) {
      removeUploadedFile(req.file.path);
      return res.status(400).json({ success: false, message: 'Profil member untuk user ini tidak ditemukan.' });
    }

    await pool.query(`UPDATE member_profiles SET ${photoColumn} = ? WHERE user_id = ?`, [pictureUrl, id]);

    if (memberProfiles[0].profile_picture) {
      removeUploadedFile(memberProfiles[0].profile_picture);
    }

    const updatedUser = await getUserProfileById(id, {
      includeBirthDate: Number(req.user?.id) === Number(id),
    });

    res.status(200).json({
      success: true,
      message: 'Foto profil berhasil diperbarui.',
      data: {
        profile_picture: pictureUrl,
        user: updatedUser,
      },
    });
  } catch (error) {
    if (req.file) {
      removeUploadedFile(req.file.path);
    }
    logger.error('Upload profile picture error', error, { requester_id: req.user?.id, target_user_id: req.params?.id });
    res.status(500).json({ success: false, message: 'Gagal mengunggah foto profil.' });
  }
};

/**
 * Delete profile picture
 */
const deleteProfilePicture = async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.id !== parseInt(id, 10) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to update this user' });
    }

    const user = await getUserProfileById(id, {
      includeBirthDate: Number(req.user?.id) === Number(id),
    });
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const photoColumn = await ensureMemberPhotoColumn();
    const [memberProfiles] = await pool.query(
      `SELECT id, ${photoColumn} AS profile_picture FROM member_profiles WHERE user_id = ? LIMIT 1`,
      [id]
    );

    if (memberProfiles.length === 0) {
      return res.status(400).json({ success: false, message: 'Profil member untuk user ini tidak ditemukan.' });
    }

    if (!memberProfiles[0].profile_picture) {
      return res.status(400).json({ success: false, message: 'Foto profil tidak ditemukan.' });
    }

    await pool.query(`UPDATE member_profiles SET ${photoColumn} = NULL WHERE user_id = ?`, [id]);
    removeUploadedFile(memberProfiles[0].profile_picture);

    const updatedUser = await getUserProfileById(id, {
      includeBirthDate: Number(req.user?.id) === Number(id),
    });

    res.status(200).json({
      success: true,
      message: 'Foto profil berhasil dihapus.',
      data: {
        user: updatedUser,
      },
    });
  } catch (error) {
    logger.error('Delete profile picture error', error, { requester_id: req.user?.id, target_user_id: req.params?.id });
    res.status(500).json({ success: false, message: 'Gagal menghapus foto profil.' });
  }
};

const getUpcomingBirthdays = async (req, res) => {
  try {
    const rawLimit = Number.parseInt(String(req.query.limit || ''), 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 10) : 7;
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const [rows] = await pool.query(
      `SELECT u.id, u.full_name, mp.date_of_birth
       FROM member_profiles mp
       INNER JOIN users u ON u.id = mp.user_id
       WHERE u.role = 'member'
         AND u.status = 'active'
         AND mp.date_of_birth IS NOT NULL`
    );

    const birthdays = rows
      .map((row) => {
        const birthDateValue = String(row.date_of_birth || '').slice(0, 10);
        const birthDateValidation = validateBirthDate(birthDateValue);

        if (!birthDateValidation.valid || !birthDateValidation.normalized) {
          return null;
        }

        const [year, month, day] = birthDateValidation.normalized.split('-').map((part) => Number(part));
        const nextBirthday = getNextBirthdayDate(month, day, today);

        return {
          id: row.id,
          full_name: row.full_name,
          birthday_label: formatBirthdayLabel(month, day),
          birthday_month: month,
          birthday_day: day,
          days_until_birthday: differenceInDays(nextBirthday, today),
          next_age: nextBirthday.getUTCFullYear() - year,
        };
      })
      .filter(Boolean)
      .sort((left, right) => {
        if (left.days_until_birthday !== right.days_until_birthday) {
          return left.days_until_birthday - right.days_until_birthday;
        }

        return String(left.full_name || '').localeCompare(String(right.full_name || ''), 'id');
      })
      .slice(0, limit);

    return res.status(200).json({
      success: true,
      message: 'Daftar ulang tahun terdekat berhasil diambil.',
      data: {
        count: birthdays.length,
        birthdays,
      },
    });
  } catch (error) {
    logger.error('Get upcoming birthdays error', error, { admin_id: req.user?.id });
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const exportApplicationData = async (req, res) => {
  try {
    const adminUserId = Number(req.user?.id);
    const passwordConfirmation = await confirmAdminPassword(adminUserId, req.body?.password);

    if (passwordConfirmation.error) {
      return res.status(403).json({ success: false, message: passwordConfirmation.error });
    }

    const payload = await buildExportPayload();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const tableCount = Object.keys(payload?.tables || {}).length;
    const totalRows = Object.values(payload?.tables || {}).reduce(
      (total, rows) => total + (Array.isArray(rows) ? rows.length : 0),
      0
    );

    await recordAdminAudit(req, {
      action: 'application.export',
      entity_type: 'application',
      metadata: {
        table_count: tableCount,
        total_rows: totalRows,
        warnings_count: payload?.warnings?.length || 0,
      },
    });

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ptijs-backup-${timestamp}.json"`);
    return res.status(200).send(JSON.stringify(payload, null, 2));
  } catch (error) {
    logger.error('Export application data error', error, { admin_id: req.user?.id });
    return res.status(error.statusCode || 500).json({ success: false, message: error.message || 'Gagal export data aplikasi.' });
  }
};

const resetApplicationData = async (req, res) => {
  const adminUserId = Number(req.user?.id);
  const connection = await pool.getConnection();

  try {
    const passwordConfirmation = await confirmAdminPassword(adminUserId, req.body?.password);

    if (passwordConfirmation.error) {
      connection.release();
      return res.status(403).json({ success: false, message: passwordConfirmation.error });
    }

    const existingTables = await getExistingTables();
    const targetTables = RESET_TABLE_CANDIDATES.filter((tableName) => existingTables.includes(tableName));

    await connection.beginTransaction();
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');

    const results = [];

    for (const tableName of targetTables) {
      const [countRows] = await connection.query(`SELECT COUNT(*) AS total FROM ${quoteIdentifier(tableName)}`);
      await connection.query(`TRUNCATE TABLE ${quoteIdentifier(tableName)}`);
      results.push({
        table: tableName,
        deleted_rows: Number(countRows[0]?.total || 0),
      });
    }

    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    await connection.commit();
    connection.release();

    await recordAdminAudit(req, {
      action: 'application.reset',
      entity_type: 'application',
      metadata: {
        affected_tables: results,
        deleted_rows: results.reduce((total, item) => total + Number(item.deleted_rows || 0), 0),
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Data operasional aplikasi berhasil di-reset. Akun user/admin tetap dipertahankan.',
      data: {
        reset_at: new Date().toISOString(),
        affected_tables: results,
      },
    });
  } catch (error) {
    await connection.rollback();
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    connection.release();
    logger.error('Reset application data error', error, { admin_id: req.user?.id });
    return res.status(500).json({
      success: false,
      message: 'Gagal reset data aplikasi.',
    });
  }
};

module.exports = {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  deactivateUser,
  activateUser,
  getMyProfile,
  getMyMemberSummary,
  updateMyPassword,
  uploadProfilePicture,
  deleteProfilePicture,
  getUpcomingBirthdays,
  exportApplicationData,
  resetApplicationData,
};
