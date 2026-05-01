const { env } = require('../config/env');
const systemLogService = require('../services/systemLogService');

const formatMeta = (meta) => {
  if (!meta || typeof meta !== 'object') {
    return '';
  }

  const entries = Object.entries(meta)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}=${String(value)}`);

  return entries.length > 0 ? ` ${entries.join(' ')}` : '';
};

const writeLog = (level, message, meta) => {
  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] ${level.toUpperCase()} ${message}${formatMeta(meta)}`;

  systemLogService.appendEntry({
    type: 'application',
    level,
    endpoint: meta?.path || '',
    message,
    detail: meta || null,
    timestamp,
  });

  if (level === 'error') {
    console.error(line);
    return;
  }

  if (level === 'warn') {
    console.warn(line);
    return;
  }

  console.log(line);
};

const logger = {
  info(message, meta) {
    writeLog('info', message, meta);
  },
  warn(message, meta) {
    writeLog('warn', message, meta);
  },
  error(message, error, meta) {
    const payload = {
      ...meta,
      error: error instanceof Error ? error.message : String(error || ''),
    };

    if (env.nodeEnv === 'development' && error instanceof Error && error.stack) {
      payload.stack = error.stack.split('\n')[0];
    }

    writeLog('error', message, payload);
  },
};

module.exports = logger;
