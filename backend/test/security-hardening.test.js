const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { canAccessUserResource } = require('../src/utils/authorization');
const { getActiveSessionConflictMessage } = require('../src/utils/attendanceSessions');
const { createRateLimiter } = require('../src/middlewares/rateLimitMiddleware');
const roleMiddleware = require('../src/middlewares/roleMiddleware');
const { validateBirthDate, validatePassword } = require('../src/utils/validators');
const {
  buildSafeFilename,
  createMimeAndExtensionFilter,
  validateUploadedFileSignature,
} = require('../src/utils/uploadSecurity');
const { setUploadResponseHeaders } = require('../src/utils/uploadResponse');
const requestSanitizer = require('../src/middlewares/requestSanitizer');

test('authorization only allows admin or owner to access a user resource', () => {
  assert.equal(canAccessUserResource({ id: 7, role: 'member' }, 7), true);
  assert.equal(canAccessUserResource({ id: 7, role: 'member' }, 8), false);
  assert.equal(canAccessUserResource({ id: 1, role: 'admin' }, 999), true);
});

test('public registration payload cannot self-assign admin role or donor status', () => {
  const originalEnv = { ...process.env };
  const modulePaths = {
    authController: require.resolve('../src/controllers/authController'),
    pool: require.resolve('../src/config/database'),
    env: require.resolve('../src/config/env'),
  };
  const originalCacheEntries = {};

  for (const key of Object.keys(modulePaths)) {
    originalCacheEntries[key] = require.cache[modulePaths[key]];
  }

  try {
    process.env.DB_HOST = process.env.DB_HOST || '127.0.0.1';
    process.env.DB_PORT = process.env.DB_PORT || '3306';
    process.env.DB_NAME = process.env.DB_NAME || 'ptijs';
    process.env.DB_USER = process.env.DB_USER || 'ptijs_app';
    process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'strong-password';
    process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'https://app.example.com';
    process.env.FRONTEND_URLS = process.env.FRONTEND_URLS || 'https://app.example.com';
    process.env.PORT = process.env.PORT || '5000';
    process.env.NODE_ENV = process.env.NODE_ENV || 'test';
    process.env.API_URL = process.env.API_URL || 'https://api.example.com';
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'a-very-long-random-token-value-with-entropy-123456';

    require.cache[modulePaths.pool] = {
      id: modulePaths.pool,
      filename: modulePaths.pool,
      loaded: true,
      exports: {
        query: async () => [[]],
        getConnection: async () => ({
          query: async () => [[]],
          release() {},
          beginTransaction: async () => {},
          commit: async () => {},
          rollback: async () => {},
        }),
      },
    };
    delete require.cache[modulePaths.authController];
    const { normalizeRegistrationPayload } = require('../src/controllers/authController');
    const payload = normalizeRegistrationPayload({
      email: ' ADMIN@Example.COM ',
      username: '  promoted-admin ',
      password: 'Secret123',
      full_name: '  Test User ',
      role: 'admin',
      is_donor: true,
    });

    assert.equal(payload.email, 'admin@example.com');
    assert.equal(payload.username, 'promoted-admin');
    assert.equal(payload.full_name, 'Test User');
    assert.equal(payload.role, 'member');
    assert.equal(payload.is_donor, false);
  } finally {
    Object.keys(process.env).forEach((key) => {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    });
    Object.assign(process.env, originalEnv);

    for (const [key, modulePath] of Object.entries(modulePaths)) {
      if (originalCacheEntries[key]) {
        require.cache[modulePath] = originalCacheEntries[key];
      } else {
        delete require.cache[modulePath];
      }
    }
  }
});

test('active session guard returns safe conflict messaging', () => {
  assert.equal(getActiveSessionConflictMessage(0), null);
  assert.match(getActiveSessionConflictMessage(1), /already exists/i);
  assert.match(getActiveSessionConflictMessage(2), /multiple active attendance sessions/i);
});

test('feature flags default dangerous routes to disabled', () => {
  const originalEnv = { ...process.env };
  const envModulePath = require.resolve('../src/config/env');

  try {
    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_PORT = '3306';
    process.env.DB_NAME = 'ptijs';
    process.env.DB_USER = 'ptijs_app';
    process.env.DB_PASSWORD = 'strong-password';
    process.env.FRONTEND_URL = 'https://app.example.com';
    process.env.FRONTEND_URLS = 'https://app.example.com';
    process.env.PORT = '5000';
    process.env.NODE_ENV = 'production';
    process.env.API_URL = 'https://api.example.com';
    process.env.JWT_SECRET = 'a-very-long-random-token-value-with-entropy-123456';
    delete process.env.ENABLE_DANGEROUS_ADMIN_ROUTES;
    delete process.env.ENABLE_MEMBER_STREAK_RESET;

    delete require.cache[envModulePath];
    const env = require('../src/config/env').env;
    assert.equal(env.enableDangerousAdminRoutes, false);
    assert.equal(env.enableMemberStreakReset, false);
  } finally {
    Object.keys(process.env).forEach((key) => {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    });
    Object.assign(process.env, originalEnv);
    delete require.cache[envModulePath];
  }
});

test('rate limiter blocks requests after threshold is exceeded', () => {
  const limiter = createRateLimiter({
    windowMs: 60_000,
    max: 2,
    keyGenerator: () => 'test-key',
    message: 'blocked',
  });

  const req = { ip: '127.0.0.1', baseUrl: '/api/test', path: '/x' };
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };

  let nextCalls = 0;
  const next = () => { nextCalls += 1; };

  limiter(req, res, next);
  limiter(req, res, next);
  limiter(req, res, next);

  assert.equal(nextCalls, 2);
  assert.equal(res.statusCode, 429);
  assert.equal(res.body.message, 'blocked');
});

test('role middleware rejects users outside the allowed role list', () => {
  const middleware = roleMiddleware(['admin']);
  const req = {
    user: {
      id: 7,
      role: 'member',
    },
  };
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };

  let nextCalls = 0;
  middleware(req, res, () => {
    nextCalls += 1;
  });

  assert.equal(nextCalls, 0);
  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /(only admin|hanya admin)/i);
});

test('auth middleware accepts a valid auth cookie when Authorization header is absent', async () => {
  const originalVerify = require('jsonwebtoken').verify;
  const originalPoolModule = require.cache[require.resolve('../src/config/database')];
  const originalEnvModule = require.cache[require.resolve('../src/config/env')];

  try {
    require.cache[require.resolve('../src/config/database')] = {
      id: require.resolve('../src/config/database'),
      filename: require.resolve('../src/config/database'),
      loaded: true,
      exports: {
        query: async () => [[{
          id: 9,
          email: 'member@example.com',
          username: 'member9',
          full_name: 'Member Nine',
          role: 'member',
          status: 'active',
        }]],
      },
    };
    require.cache[require.resolve('../src/config/env')] = {
      id: require.resolve('../src/config/env'),
      filename: require.resolve('../src/config/env'),
      loaded: true,
      exports: {
        env: {
          jwtSecret: 'test-secret',
        },
      },
    };
    delete require.cache[require.resolve('../src/middlewares/authMiddleware')];
    require('jsonwebtoken').verify = () => ({ id: 9 });

    const middleware = require('../src/middlewares/authMiddleware');
    const req = {
      headers: {
        cookie: 'ptijs_auth=valid-cookie-token',
      },
    };
    const res = {
      statusCode: 200,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
    let nextCalled = false;

    await middleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user.id, 9);
    assert.equal(req.user.role, 'member');
  } finally {
    require('jsonwebtoken').verify = originalVerify;
    delete require.cache[require.resolve('../src/middlewares/authMiddleware')];
    if (originalPoolModule) {
      require.cache[require.resolve('../src/config/database')] = originalPoolModule;
    } else {
      delete require.cache[require.resolve('../src/config/database')];
    }
    if (originalEnvModule) {
      require.cache[require.resolve('../src/config/env')] = originalEnvModule;
    } else {
      delete require.cache[require.resolve('../src/config/env')];
    }
  }
});

test('upload filter only accepts matching mime and file extension pairs', () => {
  const filter = createMimeAndExtensionFilter(
    {
      'image/jpeg': '.jpg',
      'image/png': '.png',
    },
    'bad file'
  );

  let accepted = false;
  filter({}, { mimetype: 'image/jpeg', originalname: 'photo.jpg' }, (error, allow) => {
    assert.equal(error, null);
    accepted = allow;
  });
  assert.equal(accepted, true);

  filter({}, { mimetype: 'image/jpeg', originalname: 'photo.png' }, (error) => {
    assert.match(error.message, /bad file/);
  });
});

test('password validation rejects weak passwords and accepts stronger ones', () => {
  assert.equal(validatePassword('short1').valid, false);
  assert.equal(validatePassword('allletters').valid, false);
  assert.equal(validatePassword('12345678').valid, false);
  assert.equal(validatePassword('secure123').valid, true);
});

test('birth date validation rejects future and malformed dates while accepting valid member birthdays', () => {
  assert.equal(validateBirthDate('').valid, true);
  assert.equal(validateBirthDate('', { required: true }).valid, false);
  assert.equal(validateBirthDate('2026-13-40').valid, false);
  assert.equal(validateBirthDate('2999-01-01').valid, false);
  assert.equal(validateBirthDate('2000-05-20', { required: true }).valid, true);
});

test('safe upload filename is generated from trusted mime map', () => {
  const filename = buildSafeFilename('gallery', 'image/webp', {
    'image/webp': '.webp',
  });

  assert.match(filename, /^gallery-\d+-[a-f0-9]{16}\.webp$/);
});

test('upload responses set defensive headers for public assets', () => {
  const headers = new Map();
  const res = {
    setHeader(name, value) {
      headers.set(name, value);
    },
  };

  setUploadResponseHeaders(res);

  assert.equal(headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(headers.get('Cache-Control'), 'public, max-age=3600');
});

test('security headers include CSP and restrictive browser policies', () => {
  const originalEnv = { ...process.env };
  const envModulePath = require.resolve('../src/config/env');
  const securityHeadersModulePath = require.resolve('../src/middlewares/securityHeaders');
  try {
    process.env.DB_HOST = process.env.DB_HOST || '127.0.0.1';
    process.env.DB_PORT = process.env.DB_PORT || '3306';
    process.env.DB_NAME = process.env.DB_NAME || 'ptijs';
    process.env.DB_USER = process.env.DB_USER || 'ptijs_app';
    process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'strong-password';
    process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'https://app.example.com';
    process.env.FRONTEND_URLS = process.env.FRONTEND_URLS || 'https://app.example.com';
    process.env.PORT = process.env.PORT || '5000';
    process.env.NODE_ENV = process.env.NODE_ENV || 'production';
    process.env.API_URL = process.env.API_URL || 'https://api.example.com';
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'a-very-long-random-token-value-with-entropy-123456';

    delete require.cache[envModulePath];
    delete require.cache[securityHeadersModulePath];
    const securityHeaders = require('../src/middlewares/securityHeaders');
    const headers = new Map();
    const req = {
      secure: true,
      headers: {
        'x-forwarded-proto': 'https',
      },
    };
    const res = {
      setHeader(name, value) {
        headers.set(name, value);
      },
    };

    securityHeaders(req, res, () => {});

    assert.match(headers.get('Content-Security-Policy'), /default-src 'self'/);
    assert.match(headers.get('Content-Security-Policy'), /object-src 'none'/);
    assert.equal(headers.get('X-Frame-Options'), 'DENY');
    assert.equal(headers.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains');
  } finally {
    Object.keys(process.env).forEach((key) => {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    });
    Object.assign(process.env, originalEnv);
    delete require.cache[envModulePath];
    delete require.cache[securityHeadersModulePath];
  }
});

test('uploaded file signature validation rejects spoofed content', () => {
  const tempFilePath = path.join(os.tmpdir(), `ptijs-upload-test-${Date.now()}.png`);

  try {
    fs.writeFileSync(tempFilePath, Buffer.from('not-a-real-png-file', 'utf8'));

    const errorMessage = validateUploadedFileSignature({
      file: {
        path: tempFilePath,
        mimetype: 'image/png',
      },
      allowedMimeToExtension: {
        'image/png': '.png',
      },
      invalidMessage: 'bad content',
    });

    assert.equal(errorMessage, 'bad content');
  } finally {
    if (fs.existsSync(tempFilePath)) {
      fs.unlinkSync(tempFilePath);
    }
  }
});

test('env validation rejects weak placeholder secrets in production mode', () => {
  const originalEnv = { ...process.env };
  const envModulePath = require.resolve('../src/config/env');

  try {
    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_PORT = '3306';
    process.env.DB_NAME = 'ptijs';
    process.env.DB_USER = 'ptijs_app';
    process.env.DB_PASSWORD = 'strong-password';
    process.env.FRONTEND_URL = 'https://app.example.com';
    process.env.FRONTEND_URLS = 'https://app.example.com';
    process.env.PORT = '5000';
    process.env.NODE_ENV = 'production';
    process.env.API_URL = 'https://api.example.com';
    process.env.JWT_SECRET = 'change-this-jwt-secret-before-public-deploy';

    delete require.cache[envModulePath];
    assert.throws(() => require('../src/config/env'), /JWT_SECRET/);

    process.env.JWT_SECRET = 'a-very-long-random-token-value-with-entropy-123456';
    delete require.cache[envModulePath];
    const validateEnv = require('../src/config/env').validateEnv;
    assert.doesNotThrow(() => validateEnv());
  } finally {
    Object.keys(process.env).forEach((key) => {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    });
    Object.assign(process.env, originalEnv);
    delete require.cache[envModulePath];
  }
});

test('request logging middleware skips health probes and logs request metadata for other routes', () => {
  const originalEnv = { ...process.env };
  const modulePaths = {
    env: require.resolve('../src/config/env'),
    logger: require.resolve('../src/utils/logger'),
    middleware: require.resolve('../src/middlewares/requestLogging'),
  };
  const originalCacheEntries = {};

  for (const key of Object.keys(modulePaths)) {
    originalCacheEntries[key] = require.cache[modulePaths[key]];
  }

  const infoCalls = [];
  const warnCalls = [];
  const errorCalls = [];

  try {
    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_PORT = '3306';
    process.env.DB_NAME = 'ptijs';
    process.env.DB_USER = 'ptijs_app';
    process.env.DB_PASSWORD = 'strong-password';
    process.env.FRONTEND_URL = 'https://app.example.com';
    process.env.FRONTEND_URLS = 'https://app.example.com';
    process.env.PORT = '5000';
    process.env.NODE_ENV = 'production';
    process.env.API_URL = 'https://api.example.com';
    process.env.JWT_SECRET = 'a-very-long-random-token-value-with-entropy-123456';
    process.env.ACCESS_LOG_ENABLED = 'true';

    require.cache[modulePaths.logger] = {
      id: modulePaths.logger,
      filename: modulePaths.logger,
      loaded: true,
      exports: {
        info(message, meta) {
          infoCalls.push({ message, meta });
        },
        warn(message, meta) {
          warnCalls.push({ message, meta });
        },
        error(message, error, meta) {
          errorCalls.push({ message, error, meta });
        },
      },
    };

    delete require.cache[modulePaths.env];
    delete require.cache[modulePaths.middleware];
    const requestLogging = require('../src/middlewares/requestLogging');

    const req = {
      method: 'GET',
      path: '/api/users',
      originalUrl: '/api/users?page=2',
      requestId: 'req-123',
      headers: {
        'x-forwarded-for': '203.0.113.10, 10.0.0.1',
      },
      ip: '10.0.0.2',
      socket: {
        remoteAddress: '10.0.0.3',
      },
    };
    let finishHandler = null;
    const res = {
      statusCode: 200,
      on(eventName, handler) {
        if (eventName === 'finish') {
          finishHandler = handler;
        }
      },
    };

    let nextCalls = 0;
    requestLogging(req, res, () => {
      nextCalls += 1;
    });
    assert.equal(nextCalls, 1);
    assert.equal(typeof finishHandler, 'function');

    finishHandler();

    assert.equal(infoCalls.length, 1);
    assert.equal(infoCalls[0].message, 'Request completed');
    assert.equal(infoCalls[0].meta.request_id, 'req-123');
    assert.equal(infoCalls[0].meta.ip, '203.0.113.10');
    assert.equal(warnCalls.length, 0);
    assert.equal(errorCalls.length, 0);

    const healthReq = {
      path: '/health',
    };
    requestLogging(healthReq, res, () => {
      nextCalls += 1;
    });
    assert.equal(nextCalls, 2);
    assert.equal(infoCalls.length, 1);
  } finally {
    Object.keys(process.env).forEach((key) => {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    });
    Object.assign(process.env, originalEnv);

    for (const [key, modulePath] of Object.entries(modulePaths)) {
      if (originalCacheEntries[key]) {
        require.cache[modulePath] = originalCacheEntries[key];
      } else {
        delete require.cache[modulePath];
      }
    }
  }
});

test('auth middleware rejects expired tokens before reaching protected handlers', async () => {
  const originalEnv = { ...process.env };
  const modulePaths = {
    auth: require.resolve('../src/middlewares/authMiddleware'),
    jwt: require.resolve('jsonwebtoken'),
    pool: require.resolve('../src/config/database'),
    env: require.resolve('../src/config/env'),
  };
  const originalCacheEntries = {};

  for (const key of Object.keys(modulePaths)) {
    originalCacheEntries[key] = require.cache[modulePaths[key]];
  }

  try {
    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_PORT = '3306';
    process.env.DB_NAME = 'ptijs';
    process.env.DB_USER = 'ptijs_app';
    process.env.DB_PASSWORD = 'strong-password';
    process.env.FRONTEND_URL = 'https://app.example.com';
    process.env.FRONTEND_URLS = 'https://app.example.com';
    process.env.PORT = '5000';
    process.env.NODE_ENV = 'production';
    process.env.API_URL = 'https://api.example.com';
    process.env.JWT_SECRET = 'a-very-long-random-token-value-with-entropy-123456';

    delete require.cache[modulePaths.auth];
    require.cache[modulePaths.jwt] = {
      id: modulePaths.jwt,
      filename: modulePaths.jwt,
      loaded: true,
      exports: {
        verify() {
          const error = new Error('jwt expired');
          error.name = 'TokenExpiredError';
          throw error;
        },
      },
    };
    require.cache[modulePaths.pool] = {
      id: modulePaths.pool,
      filename: modulePaths.pool,
      loaded: true,
      exports: {
        query: async () => [[]],
      },
    };
    require.cache[modulePaths.env] = {
      id: modulePaths.env,
      filename: modulePaths.env,
      loaded: true,
      exports: {
        env: {
          jwtSecret: process.env.JWT_SECRET,
        },
      },
    };

    const authMiddleware = require('../src/middlewares/authMiddleware');
    const req = {
      headers: {
        authorization: 'Bearer expired-token',
      },
    };
    const res = {
      statusCode: 200,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };

    let nextCalls = 0;
    await authMiddleware(req, res, () => {
      nextCalls += 1;
    });

    assert.equal(nextCalls, 0);
    assert.equal(res.statusCode, 401);
    assert.match(res.body.message, /token has expired/i);
  } finally {
    Object.keys(process.env).forEach((key) => {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    });
    Object.assign(process.env, originalEnv);

    for (const [key, modulePath] of Object.entries(modulePaths)) {
      if (originalCacheEntries[key]) {
        require.cache[modulePath] = originalCacheEntries[key];
      } else {
        delete require.cache[modulePath];
      }
    }
  }
});

test('auth middleware blocks inactive users even with a syntactically valid token', async () => {
  const originalEnv = { ...process.env };
  const modulePaths = {
    auth: require.resolve('../src/middlewares/authMiddleware'),
    jwt: require.resolve('jsonwebtoken'),
    pool: require.resolve('../src/config/database'),
    env: require.resolve('../src/config/env'),
  };
  const originalCacheEntries = {};

  for (const key of Object.keys(modulePaths)) {
    originalCacheEntries[key] = require.cache[modulePaths[key]];
  }

  try {
    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_PORT = '3306';
    process.env.DB_NAME = 'ptijs';
    process.env.DB_USER = 'ptijs_app';
    process.env.DB_PASSWORD = 'strong-password';
    process.env.FRONTEND_URL = 'https://app.example.com';
    process.env.FRONTEND_URLS = 'https://app.example.com';
    process.env.PORT = '5000';
    process.env.NODE_ENV = 'production';
    process.env.API_URL = 'https://api.example.com';
    process.env.JWT_SECRET = 'a-very-long-random-token-value-with-entropy-123456';

    delete require.cache[modulePaths.auth];
    require.cache[modulePaths.jwt] = {
      id: modulePaths.jwt,
      filename: modulePaths.jwt,
      loaded: true,
      exports: {
        verify() {
          return { id: 99 };
        },
      },
    };
    require.cache[modulePaths.pool] = {
      id: modulePaths.pool,
      filename: modulePaths.pool,
      loaded: true,
      exports: {
        query: async () => [[{
          id: 99,
          email: 'user@example.com',
          username: 'user99',
          full_name: 'Inactive User',
          role: 'member',
          status: 'inactive',
        }]],
      },
    };
    require.cache[modulePaths.env] = {
      id: modulePaths.env,
      filename: modulePaths.env,
      loaded: true,
      exports: {
        env: {
          jwtSecret: process.env.JWT_SECRET,
        },
      },
    };

    const authMiddleware = require('../src/middlewares/authMiddleware');
    const req = {
      headers: {
        authorization: 'Bearer valid-token',
      },
    };
    const res = {
      statusCode: 200,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };

    let nextCalls = 0;
    await authMiddleware(req, res, () => {
      nextCalls += 1;
    });

    assert.equal(nextCalls, 0);
    assert.equal(res.statusCode, 403);
    assert.match(res.body.message, /not active/i);
  } finally {
    Object.keys(process.env).forEach((key) => {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    });
    Object.assign(process.env, originalEnv);

    for (const [key, modulePath] of Object.entries(modulePaths)) {
      if (originalCacheEntries[key]) {
        require.cache[modulePath] = originalCacheEntries[key];
      } else {
        delete require.cache[modulePath];
      }
    }
  }
});

test('production env rejects localhost public URLs', () => {
  const originalEnv = { ...process.env };
  const envModulePath = require.resolve('../src/config/env');

  try {
    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_PORT = '3306';
    process.env.DB_NAME = 'ptijs';
    process.env.DB_USER = 'ptijs_app';
    process.env.DB_PASSWORD = 'strong-password';
    process.env.FRONTEND_URL = 'http://localhost:8080';
    process.env.FRONTEND_URLS = 'http://localhost:8080';
    process.env.PORT = '5000';
    process.env.NODE_ENV = 'production';
    process.env.API_URL = 'http://localhost:5000';
    process.env.JWT_SECRET = 'a-very-long-random-token-value-with-entropy-123456';

    delete require.cache[envModulePath];
    assert.throws(() => require('../src/config/env'), /(Production FRONTEND_URL|Production API_URL)/);
  } finally {
    Object.keys(process.env).forEach((key) => {
      if (!(key in originalEnv)) {
        delete process.env[key];
      }
    });
    Object.assign(process.env, originalEnv);
    delete require.cache[envModulePath];
  }
});

test('request sanitizer strips null bytes and prototype pollution keys', () => {
  const req = {
    body: {
      name: 'Admin\u0000User',
      nested: {
        __proto__: { polluted: true },
        safe: 'ok',
      },
    },
    query: {
      keyword: 'monitoring\u0000',
    },
  };

  let nextCalled = false;
  requestSanitizer(req, {}, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.body.name, 'AdminUser');
  assert.equal(req.body.nested.safe, 'ok');
  assert.equal(Object.prototype.hasOwnProperty.call(req.body.nested, '__proto__'), false);
  assert.equal(req.query.keyword, 'monitoring');
});
