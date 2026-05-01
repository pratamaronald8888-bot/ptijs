const jwt = require('jsonwebtoken');
const pool = require('../config/database');
const { env } = require('../config/env');
const logger = require('../utils/logger');
const AUTH_COOKIE_NAME = 'ptijs_auth';

const readCookieValue = (cookieHeader, cookieName) => {
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return null;
  }

  const cookies = cookieHeader.split(';');
  for (const cookieEntry of cookies) {
    const [rawName, ...rest] = cookieEntry.trim().split('=');
    if (rawName !== cookieName) {
      continue;
    }

    return decodeURIComponent(rest.join('='));
  }

  return null;
};

/**
 * Middleware to verify JWT token
 * Extracts token from Authorization header and validates it
 * Adds user info to request object
 */
const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7)
      : null;
    const cookieToken = readCookieValue(req.headers.cookie, AUTH_COOKIE_NAME);
    const token = bearerToken || cookieToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'No token provided. Please log in.',
      });
    }

    // Verify token
    const decoded = jwt.verify(token, env.jwtSecret);
    const [rows] = await pool.query(
      'SELECT id, email, username, full_name, role, status FROM users WHERE id = ? LIMIT 1',
      [decoded.id]
    );
    const currentUser = rows[0];

    if (!currentUser) {
      return res.status(401).json({
        success: false,
        message: 'User account was not found. Please log in again.',
      });
    }

    if (currentUser.status !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'User account is not active.',
      });
    }

    req.user = {
      id: Number(currentUser.id),
      email: currentUser.email,
      username: currentUser.username,
      full_name: currentUser.full_name,
      role: currentUser.role,
      status: currentUser.status,
    };
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      logger.warn('Expired token rejected');
      return res.status(401).json({
        success: false,
        message: 'Token has expired. Please log in again.',
      });
    }

    logger.warn('Invalid token rejected', { reason: error.message });
    
    return res.status(401).json({
      success: false,
      message: 'Invalid token. Please log in again.',
    });
  }
};

module.exports = authMiddleware;
