const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const rootEnvPath = path.join(__dirname, '../../../.env');
const backendEnvPath = path.join(__dirname, '../../.env');
const preferredEnvPath = fs.existsSync(rootEnvPath) ? rootEnvPath : backendEnvPath;

dotenv.config({ path: preferredEnvPath });

const REQUIRED_ENV_KEYS = [
  'DB_HOST',
  'DB_PORT',
  'DB_NAME',
  'DB_USER',
  'DB_PASSWORD',
  'JWT_SECRET',
  'FRONTEND_URL',
];

const WEAK_SECRET_PATTERNS = [
  /change[-_ ]?this/i,
  /your[_ -]?super[_ -]?secret/i,
  /default/i,
  /example/i,
  /password/i,
  /secret/i,
];

const normalizeNodeEnv = (value) => {
  const normalized = String(value || 'development').trim().toLowerCase();
  return ['development', 'test', 'production'].includes(normalized) ? normalized : 'development';
};

const isBlank = (value) => typeof value !== 'string' || value.trim() === '';

const assertRequired = (key, value, errors) => {
  if (isBlank(value)) {
    errors.push(`${key} is required`);
  }
};

const assertStrongJwtSecret = (value, errors) => {
  if (isBlank(value)) {
    return;
  }

  const trimmed = String(value).trim();

  if (trimmed.length < 32) {
    errors.push('JWT_SECRET must be at least 32 characters long');
  }

  if (WEAK_SECRET_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    errors.push('JWT_SECRET must not use placeholder or weak default text');
  }
};

const assertPort = (key, value, errors) => {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    errors.push(`${key} must be a valid TCP port`);
  }
};

const parseInteger = (value, defaultValue) => {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isInteger(parsed) ? parsed : defaultValue;
};

const parseBoolean = (value, defaultValue = false) => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return value === 1;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(normalized)) {
      return true;
    }
    if (['0', 'false', 'no', 'off'].includes(normalized)) {
      return false;
    }
  }

  return defaultValue;
};

const parseOriginList = (...values) => (
  [...new Set(
    values
      .filter((value) => !isBlank(value))
      .flatMap((value) => String(value).split(','))
      .map((value) => value.trim())
      .filter(Boolean)
  )]
);

const isValidHttpUrl = (value) => {
  try {
    const parsed = new URL(String(value).trim());
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
};

const isUnsafePublicHost = (value) => {
  try {
    const { hostname } = new URL(String(value).trim());
    return ['localhost', '127.0.0.1', '0.0.0.0'].includes(hostname);
  } catch {
    return true;
  }
};

const isRunningInDocker = () => fs.existsSync('/.dockerenv');

const resolveDatabaseConfig = (nodeEnv) => {
  const rawHost = String(process.env.DB_HOST || '').trim();
  const rawPort = Number.parseInt(process.env.DB_PORT || '3306', 10);

  const shouldUseLocalDockerPortFallback =
    nodeEnv === 'development' &&
    !isRunningInDocker() &&
    rawHost === 'mysql' &&
    rawPort === 3306;

  if (shouldUseLocalDockerPortFallback) {
    return {
      host: '127.0.0.1',
      port: 3307,
    };
  }

  return {
    host: rawHost,
    port: rawPort,
  };
};

const validateEnv = () => {
  const errors = [];
  const nodeEnv = normalizeNodeEnv(process.env.NODE_ENV);
  const resolvedDb = resolveDatabaseConfig(nodeEnv);

  for (const key of REQUIRED_ENV_KEYS) {
    assertRequired(key, process.env[key], errors);
  }

  assertPort('DB_PORT', process.env.DB_PORT, errors);
  assertPort('PORT', process.env.PORT || '5000', errors);
  assertStrongJwtSecret(process.env.JWT_SECRET, errors);

  if (nodeEnv === 'production' && isBlank(process.env.API_URL)) {
    errors.push('API_URL is required in production for QR payload generation');
  }

  if (!isBlank(process.env.API_URL) && !isValidHttpUrl(process.env.API_URL)) {
    errors.push('API_URL must be a valid http(s) URL');
  }

  const allowedOrigins = parseOriginList(process.env.FRONTEND_URL, process.env.FRONTEND_URLS);
  if (allowedOrigins.length === 0) {
    errors.push('At least one frontend origin must be configured');
  }

  if (allowedOrigins.some((origin) => origin === '*')) {
    errors.push('Wildcard CORS origins are not allowed');
  }

  if (allowedOrigins.some((origin) => !isValidHttpUrl(origin))) {
    errors.push('Every FRONTEND_URL / FRONTEND_URLS entry must be a valid http(s) URL');
  }

  if (nodeEnv === 'production') {
    if (allowedOrigins.some((origin) => isUnsafePublicHost(origin))) {
      errors.push('Production FRONTEND_URL / FRONTEND_URLS must not use localhost or 127.0.0.1');
    }

    if (!isBlank(process.env.API_URL) && isUnsafePublicHost(process.env.API_URL)) {
      errors.push('Production API_URL must not use localhost or 127.0.0.1');
    }
  }

  const notificationSchedulerIntervalMs = parseInteger(process.env.NOTIFICATION_SCHEDULER_INTERVAL_MS, 60000);
  if (notificationSchedulerIntervalMs < 15000 || notificationSchedulerIntervalMs > 3600000) {
    errors.push('NOTIFICATION_SCHEDULER_INTERVAL_MS must be between 15000 and 3600000');
  }

  const whatsappQueueIntervalMs = parseInteger(process.env.WHATSAPP_QUEUE_INTERVAL_MS, 15000);
  if (whatsappQueueIntervalMs < 5000 || whatsappQueueIntervalMs > 300000) {
    errors.push('WHATSAPP_QUEUE_INTERVAL_MS must be between 5000 and 300000');
  }

  if (errors.length > 0) {
    const error = new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`);
    error.statusCode = 500;
    throw error;
  }

  return {
    nodeEnv,
    port: Number.parseInt(process.env.PORT || '5000', 10),
    db: {
      host: resolvedDb.host,
      port: resolvedDb.port,
      name: process.env.DB_NAME.trim(),
      user: process.env.DB_USER.trim(),
      password: process.env.DB_PASSWORD,
    },
    jwtSecret: process.env.JWT_SECRET,
    jwtExpire: process.env.JWT_EXPIRE || '7d',
    apiUrl: process.env.API_URL ? process.env.API_URL.trim().replace(/\/+$/, '') : '',
    frontendUrl: process.env.FRONTEND_URL.trim(),
    frontendUrls: allowedOrigins,
    trustProxy: parseBoolean(process.env.TRUST_PROXY, nodeEnv === 'production'),
    enableDangerousAdminRoutes: parseBoolean(process.env.ENABLE_DANGEROUS_ADMIN_ROUTES, false),
    enableMemberStreakReset: parseBoolean(process.env.ENABLE_MEMBER_STREAK_RESET, false),
    notificationSchedulerEnabled: parseBoolean(process.env.NOTIFICATION_SCHEDULER_ENABLED, true),
    notificationSchedulerLeader: parseBoolean(process.env.NOTIFICATION_SCHEDULER_LEADER, nodeEnv !== 'production'),
    notificationSchedulerIntervalMs,
    accessLogEnabled: parseBoolean(process.env.ACCESS_LOG_ENABLED, nodeEnv !== 'test'),
    systemLogDir: process.env.SYSTEM_LOG_DIR ? process.env.SYSTEM_LOG_DIR.trim() : '',
    whatsappEnabled: parseBoolean(process.env.WHATSAPP_ENABLED, false),
    whatsappQueueEnabled: parseBoolean(process.env.WHATSAPP_QUEUE_ENABLED, false),
    whatsappQueueIntervalMs,
    whatsappMaxPerCycle: parseInteger(process.env.WHATSAPP_MAX_PER_CYCLE, 3),
    whatsappSessionPath: process.env.WHATSAPP_SESSION_PATH
      ? process.env.WHATSAPP_SESSION_PATH.trim()
      : path.join(__dirname, '../../private/whatsapp-session'),
    whatsappPuppeteerExecutablePath: process.env.PUPPETEER_EXECUTABLE_PATH || process.env.WHATSAPP_CHROME_PATH || '',
  };
};

const env = validateEnv();

module.exports = {
  env,
  parseBoolean,
  parseOriginList,
  validateEnv,
};
