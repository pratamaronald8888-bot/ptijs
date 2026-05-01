const logger = require('../utils/logger');

/**
 * Global error handler middleware
 * Should be used as the last middleware in app.js
 */
const errorHandler = (err, req, res, next) => {
  logger.error('Unhandled request error', err, {
    request_id: req.requestId,
    method: req.method,
    path: req.originalUrl || req.path,
  });

  if (err && err.message === 'Not allowed by CORS') {
    return res.status(403).json({
      success: false,
      message: 'Origin frontend tidak diizinkan mengakses API ini.',
      request_id: req.requestId,
    });
  }

  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({
      success: false,
      message: 'Ukuran data yang dikirim terlalu besar.',
      request_id: req.requestId,
    });
  }

  const statusCode = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
  const message = statusCode >= 500 ? 'Terjadi gangguan pada server. Silakan coba lagi.' : (err.message || 'Permintaan tidak dapat diproses.');

  res.status(statusCode).json({
    success: false,
    message: message,
    request_id: req.requestId,
    ...(process.env.NODE_ENV === 'development' && err?.stack ? { stack: err.stack } : {}),
  });
};

module.exports = errorHandler;
