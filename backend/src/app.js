const express = require('express');
const cors = require('cors');
const { env } = require('./config/env');

// Import routes
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const userRoutes = require('./routes/userRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const sadhuStreakRoutes = require('./routes/sadhuStreakRoutes');
const servicePointsRoutes = require('./routes/servicePointsRoutes');
const donationRoutes = require('./routes/donationRoutes');
const donorRoutes = require('./routes/donorRoutes');
const galleryRoutes = require('./routes/galleryRoutes');
const eventsRoutes = require('./routes/eventsRoutes');
const announcementsRoutes = require('./routes/announcementsRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const monitoringRoutes = require('./routes/monitoringRoutes');
const whatsappRoutes = require('./routes/whatsappRoutes');
const dhammapadaRoutes = require('./routes/dhammapadaRoutes');
const adminDhammapadaRoutes = require('./routes/adminDhammapadaRoutes');
const dhammapadaInteractionRoutes = require('./routes/dhammapadaInteractionRoutes');
const adminDhammapadaInteractionRoutes = require('./routes/adminDhammapadaInteractionRoutes');
const dhammapadaGamificationRoutes = require('./routes/dhammapadaGamificationRoutes');
const { REMINDER_CRON_EXPRESSION } = require('./services/dhammapadaReminderService');
const { uploadStaticOptions } = require('./utils/uploadResponse');
const logger = require('./utils/logger');
const pool = require('./config/database');
const { adminAuditRequestMiddleware } = require('./services/adminAuditService');

// Import middlewares
const errorHandler = require('./middlewares/errorHandler');
const securityHeaders = require('./middlewares/securityHeaders');
const { requestContext } = require('./middlewares/requestContext');
const requestLogging = require('./middlewares/requestLogging');
const requestSanitizer = require('./middlewares/requestSanitizer');
const { createRateLimiter, byIp } = require('./middlewares/rateLimitMiddleware');

// Initialize Express app
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.trustProxy ? 1 : 0);

// Middleware setup
const allowedOrigins = env.frontendUrls;
const privateNetworkOriginPattern = /^https?:\/\/(localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(:\d+)?$/i;
const privateNetworkHostPattern = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})(:\d+)?$/i;

const isPrivateNetworkHost = (value = '') => privateNetworkHostPattern.test(String(value).trim());

app.use(securityHeaders);
app.use(requestContext);
app.use(requestLogging);
app.use(cors((req, callback) => {
  const origin = req.header('Origin');
  const forwardedHost = req.header('X-Forwarded-Host');
  const requestHost = forwardedHost || req.header('Host') || '';
  const isDevPrivateNetworkOrigin =
    env.nodeEnv !== 'production' &&
    typeof origin === 'string' &&
    privateNetworkOriginPattern.test(origin);
  const isLocalRuntimeOrigin =
    typeof origin === 'string' &&
    privateNetworkOriginPattern.test(origin) &&
    isPrivateNetworkHost(requestHost);

  if (!origin || allowedOrigins.includes(origin) || isDevPrivateNetworkOrigin || isLocalRuntimeOrigin) {
    callback(null, {
      origin: true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type'],
    });
    return;
  }

  callback(new Error('Not allowed by CORS'));
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(requestSanitizer);

// Serve static files (uploads)
const path = require('path');
app.use('/uploads/donation-proofs', (req, res) => {
  res.status(403).json({
    success: false,
    message: 'Donation proof files are protected.',
  });
});
app.use('/uploads', express.static(path.join(__dirname, '../public/uploads'), uploadStaticOptions));

// Health check route
const getHealthPayload = async () => {
  let database = 'up';

  try {
    await Promise.race([
      pool.pingDatabase(),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Database ping timeout')), 2000);
      }),
    ]);
  } catch (error) {
    logger.error('Healthcheck database ping failed', error);
    database = 'down';
  }

  return {
    success: database === 'up',
    message: database === 'up' ? 'API is running' : 'API is degraded',
    timestamp: new Date(),
    uptime_seconds: Math.round(process.uptime()),
    environment: env.nodeEnv,
    services: {
      database,
      notification_scheduler: env.notificationSchedulerEnabled
        ? (env.notificationSchedulerLeader ? 'leader-enabled' : 'replica-disabled')
        : 'disabled',
      dhammapada_reminder: REMINDER_CRON_EXPRESSION,
      whatsapp: env.whatsappEnabled ? 'enabled' : 'disabled',
    },
  };
};

app.get(['/health', '/api/health'], async (_req, res) => {
  const payload = await getHealthPayload();
  res.status(payload.success ? 200 : 503).json(payload);
});

app.get(['/readyz', '/api/readyz'], async (_req, res) => {
  const payload = await getHealthPayload();
  res.status(payload.success ? 200 : 503).json(payload);
});

app.get(['/livez', '/api/livez'], (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'API process is alive',
    timestamp: new Date(),
    uptime_seconds: Math.round(process.uptime()),
  });
});

const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: env.nodeEnv === 'production' ? 300 : 1000,
  keyGenerator: byIp('api'),
  message: 'Terlalu banyak permintaan ke API. Silakan coba lagi beberapa saat lagi.',
});

app.use('/api', apiLimiter);
app.use('/api', adminAuditRequestMiddleware);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin/monitoring', monitoringRoutes);
app.use('/api/users', userRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/streaks', sadhuStreakRoutes);
app.use('/api/service-points', servicePointsRoutes);
app.use('/api/donations', donationRoutes);
app.use('/api/donors', donorRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/announcements', announcementsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin/whatsapp', whatsappRoutes);
app.use('/api/dhammapada', dhammapadaRoutes);
app.use('/api/dhammapada', dhammapadaInteractionRoutes);
app.use('/api/dhammapada', dhammapadaGamificationRoutes);
app.use('/api/admin/dhammapada', adminDhammapadaRoutes);
app.use('/api/admin/dhammapada', adminDhammapadaInteractionRoutes);

// 404 route
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    request_id: req.requestId,
  });
});

// Error handling middleware (should be last)
app.use(errorHandler);

module.exports = app;
