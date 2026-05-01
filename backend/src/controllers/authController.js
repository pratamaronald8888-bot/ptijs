const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const { env } = require('../config/env');
const { validateBirthDate, validateEmail, validatePassword, validateRequiredFields } = require('../utils/validators');
const { buildMemberCode } = require('../utils/memberCode');
const logger = require('../utils/logger');
const {
  ensureValidNormalizedPhone,
  generateUniqueUsername,
  isPhoneLoginInput,
  normalizePhone,
} = require('../utils/userIdentity');

const findUserByPhone = async (phone, connection = pool) => {
  const [rows] = await connection.query(
    'SELECT id, email, username, phone, password, full_name, role, status, is_donor FROM users WHERE phone = ? LIMIT 1',
    [phone]
  );
  return rows[0] || null;
};

const INVALID_LOGIN_MESSAGE = 'Invalid credentials';
const AUTH_COOKIE_NAME = 'ptijs_auth';

const privateHostPattern = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(:\d+)?$/i;

const isPrivateOrLocalHost = (value = '') => privateHostPattern.test(String(value).trim());

const isHttpsRequest = (req) => {
  if (!req) {
    return false;
  }

  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return Boolean(req.secure || forwardedProto === 'https');
};

const shouldUseSecureCookie = (req) => {
  if (env.nodeEnv !== 'production') {
    return false;
  }

  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const requestHost = forwardedHost || String(req.headers.host || '').trim();

  if (isPrivateOrLocalHost(requestHost)) {
    return false;
  }

  return isHttpsRequest(req);
};

const getCookieOptions = (req) => ({
  httpOnly: true,
  secure: shouldUseSecureCookie(req),
  sameSite: 'lax',
  path: '/',
});

const normalizeRegistrationPayload = (body = {}) => {
  return {
    email: String(body.email || '').trim().toLowerCase(),
    username: typeof body.username === 'string' ? body.username.trim() : '',
    password: body.password,
    full_name: String(body.full_name || '').trim(),
    phone: body.phone,
    date_of_birth: body.date_of_birth || null,
    role: 'member',
    is_donor: false,
  };
};

/**
 * Login controller
 * Authenticates user and returns JWT token
 */
const login = async (req, res) => {
  try {
    const input = (req.body.email || req.body.username || req.body.phone || '').trim();
    const password = req.body.password;

    if (!input || !password) {
      return res.status(400).json({ success: false, message: 'Email/username/phone and password are required' });
    }

    const isEmail = input.includes('@');
    const isPhone = !isEmail && isPhoneLoginInput(input);

    let user = null;

    if (isEmail) {
      const [rows] = await pool.query(
        'SELECT id, email, username, phone, password, full_name, role, status, is_donor FROM users WHERE email = ? LIMIT 1',
        [input]
      );
      user = rows[0] || null;
    } else if (isPhone) {
      const normalizedPhone = normalizePhone(input);
      if (normalizedPhone) {
        user = await findUserByPhone(normalizedPhone);
      }
    } else {
      const [rows] = await pool.query(
        'SELECT id, email, username, phone, password, full_name, role, status, is_donor FROM users WHERE username = ? LIMIT 1',
        [input]
      );
      user = rows[0] || null;
    }

    if (!user) {
      return res.status(401).json({ success: false, message: INVALID_LOGIN_MESSAGE });
    }

    if (user.status !== 'active') {
      return res.status(401).json({ success: false, message: INVALID_LOGIN_MESSAGE });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ success: false, message: INVALID_LOGIN_MESSAGE });
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
        full_name: user.full_name,
      },
      env.jwtSecret,
      { expiresIn: env.jwtExpire }
    );

    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions(req));

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          phone: user.phone,
          full_name: user.full_name,
          role: user.role,
          status: user.status,
          is_donor: Boolean(user.is_donor),
        },
      },
    });
  } catch (error) {
    logger.error('Login error', error);
    return res.status(500).json({ success: false, message: 'Server error during login' });
  }
};

const logout = async (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, getCookieOptions(_req));
  return res.status(200).json({
    success: true,
    message: 'Logout successful',
  });
};

/**
 * Register controller
 * Creates a new user account
 */
const register = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { email, username, password, full_name, phone, date_of_birth, role, is_donor } = normalizeRegistrationPayload(req.body);

    // Validate required fields
    const validation = validateRequiredFields({ email, password, full_name }, ['email', 'password', 'full_name']);
    if (!validation.valid) {
      return res.status(400).json({ success: false, message: validation.message });
    }

    // Validate email format
    if (!validateEmail(email)) {
      return res.status(400).json({ success: false, message: 'Invalid email format' });
    }

    const phoneResult = ensureValidNormalizedPhone(phone);
    if (phoneResult.error) {
      return res.status(400).json({ success: false, message: phoneResult.error });
    }

    const birthDateValidation = validateBirthDate(date_of_birth, { required: role === 'member' });
    if (!birthDateValidation.valid) {
      return res.status(400).json({ success: false, message: birthDateValidation.message });
    }

    // Validate password strength
    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      return res.status(400).json({ success: false, message: passwordValidation.message });
    }

    // Check if email already exists
    const [existingUser] = await connection.query(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );

    if (existingUser.length > 0) {
      await connection.rollback();
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }

    if (phoneResult.value) {
      const existingPhoneUser = await findUserByPhone(phoneResult.value, connection);
      if (existingPhoneUser) {
        await connection.rollback();
        return res.status(409).json({ success: false, message: 'Nomor telepon sudah digunakan anggota lain' });
      }
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    const generatedUsername = await generateUniqueUsername(connection, {
      username,
      fullName: full_name,
      email,
    });

    // Insert new user
    const [result] = await connection.query(
      'INSERT INTO users (email, username, password, full_name, phone, role, is_donor, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())',
      [email, generatedUsername, hashedPassword, full_name, phoneResult.value, role, is_donor ? 1 : 0, 'active']
    );

    const userId = result.insertId;

    // If user is a member, also create member_profile
    if (role === 'member') {
      const memberCode = buildMemberCode(userId);
      await connection.query(
        'INSERT INTO member_profiles (user_id, member_code, join_date, full_name, phone, date_of_birth, status) VALUES (?, ?, CURDATE(), ?, ?, ?, ?)',
        [userId, memberCode, full_name, phoneResult.value, birthDateValidation.normalized, 'active']
      );
    }

    await connection.commit();

    res.status(201).json({
      success: true,
      message: 'Account created successfully. You can now log in.',
      data: {
        user: {
          id: userId,
          email,
          full_name,
          phone: phoneResult.value,
          role,
          is_donor: Boolean(is_donor),
        },
      },
    });
  } catch (error) {
    await connection.rollback();
    logger.error('Register error', error);
    if (error?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Email, username, atau nomor telepon sudah terdaftar' });
    }
    res.status(500).json({ success: false, message: 'Server error during registration' });
  } finally {
    connection.release();
  }
};

module.exports = {
  login,
  logout,
  normalizeRegistrationPayload,
  register,
};
