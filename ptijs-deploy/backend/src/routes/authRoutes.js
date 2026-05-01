const express = require('express');
const router = express.Router();
const { login, logout, register } = require('../controllers/authController');
const { createRateLimiter, byIp } = require('../middlewares/rateLimitMiddleware');

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: byIp('auth'),
  message: 'Terlalu banyak percobaan autentikasi. Silakan coba lagi nanti.',
});

/**
 * POST /api/auth/login
 * Login with email and password
 * Returns JWT token
 */
router.post('/login', authLimiter, login);
router.post('/logout', logout);

/**
 * POST /api/auth/register
 * Register new account
 * Creates user and member_profile if role is member
 */
router.post('/register', authLimiter, register);

module.exports = router;
