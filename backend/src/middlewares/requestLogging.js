const logger = require('../utils/logger');
const { env } = require('../config/env');
const monitoringService = require('../services/monitoringService');

const IGNORED_PATHS = new Set([
  '/health',
  '/api/health',
  '/readyz',
  '/api/readyz',
  '/livez',
  '/api/livez',
]);

const getClientIp = (req) => {
  const forwardedFor = typeof req.headers['x-forwarded-for'] === 'string'
    ? req.headers['x-forwarded-for'].split(',')[0].trim()
    : '';

  return forwardedFor || req.ip || req.socket?.remoteAddress || '';
};

const requestLogging = (req, res, next) => {
  if (!env.accessLogEnabled || IGNORED_PATHS.has(req.path)) {
    next();
    return;
  }

  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const requestPath = req.originalUrl || req.path;
    const meta = {
      request_id: req.requestId,
      method: req.method,
      path: requestPath,
      status: res.statusCode,
      duration_ms: durationMs.toFixed(1),
      ip: getClientIp(req),
    };

    monitoringService.recordRequest({
      path: requestPath,
      status: res.statusCode,
      durationMs,
    });

    if (res.statusCode >= 500) {
      logger.error('Request completed with server error', new Error(`HTTP ${res.statusCode}`), meta);
      return;
    }

    if (res.statusCode >= 400) {
      logger.warn('Request completed with client error', meta);
      return;
    }

    logger.info('Request completed', meta);
  });

  next();
};

module.exports = requestLogging;
