const { env } = require('./config/env');
const app = require('./app');
const pool = require('./config/database');
const { startNotificationScheduler, stopNotificationScheduler } = require('./services/notificationService');
const { startDhammapadaReminder, stopDhammapadaReminder } = require('./services/dhammapadaReminderService');
const { startWhatsAppService, stopWhatsAppService } = require('./services/whatsappService');
const logger = require('./utils/logger');

const server = app.listen(env.port, () => {
  logger.info('PTIJS backend listening', { port: env.port, env: env.nodeEnv });
  startNotificationScheduler();
  startDhammapadaReminder();
  void startWhatsAppService();
});

let shutdownRequested = false;

const shutdown = (signal) => {
  if (shutdownRequested) {
    return;
  }

  shutdownRequested = true;
  logger.info(`${signal} received, closing HTTP server`);
  stopNotificationScheduler();
  stopDhammapadaReminder();
  void stopWhatsAppService();
  server.close(() => {
    logger.info('HTTP server closed');
    pool.end();
    process.exit(0);
  });

  setTimeout(() => {
    logger.warn('Forced shutdown because graceful shutdown timed out');
    process.exit(1);
  }, 10000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (err) => {
  logger.error('Unhandled promise rejection', err);
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception', err);
  process.exit(1);
});
