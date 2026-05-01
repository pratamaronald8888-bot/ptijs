const test = require('node:test');
const assert = require('node:assert/strict');

const createJsonResponse = () => {
  const state = {
    statusCode: 200,
    body: null,
    cookies: [],
    clearedCookies: [],
  };

  return {
    ...state,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    cookie(name, value, options) {
      this.cookies.push({ name, value, options });
      return this;
    },
    clearCookie(name, options) {
      this.clearedCookies.push({ name, options });
      return this;
    },
  };
};

const withMockedModules = async (moduleMap, callback) => {
  const originalEntries = new Map();
  const touchedPaths = [];

  try {
    for (const [modulePath, exports] of Object.entries(moduleMap)) {
      const resolvedPath = require.resolve(modulePath);
      touchedPaths.push(resolvedPath);
      originalEntries.set(resolvedPath, require.cache[resolvedPath]);
      require.cache[resolvedPath] = {
        id: resolvedPath,
        filename: resolvedPath,
        loaded: true,
        exports,
      };
    }

    return await callback();
  } finally {
    for (const resolvedPath of touchedPaths) {
      const originalEntry = originalEntries.get(resolvedPath);
      if (originalEntry) {
        require.cache[resolvedPath] = originalEntry;
      } else {
        delete require.cache[resolvedPath];
      }
    }
  }
};

test('auth login sets cookie and returns sanitized user payload for active users', async () => {
  let passwordCompared = false;
  let lastJwtPayload = null;
  const authControllerPath = require.resolve('../src/controllers/authController');
  delete require.cache[authControllerPath];

  await withMockedModules({
    '../src/config/database': {
      query: async (sql, params) => {
        if (sql.includes('WHERE email = ?')) {
          return [[{
            id: 7,
            email: 'member@example.com',
            username: 'member7',
            phone: '08123456789',
            password: 'hashed-password',
            full_name: 'Member Seven',
            role: 'member',
            status: 'active',
            is_donor: 0,
          }]];
        }

        if (sql.startsWith('UPDATE users SET last_login_at')) {
          return [{ affectedRows: 1 }];
        }

        throw new Error(`Unexpected SQL in auth test: ${sql}`);
      },
    },
    bcryptjs: {
      compare: async (plain, hashed) => {
        passwordCompared = plain === 'SmokePass123' && hashed === 'hashed-password';
        return passwordCompared;
      },
    },
    jsonwebtoken: {
      sign(payload) {
        lastJwtPayload = payload;
        return 'signed.jwt.token';
      },
    },
    '../src/config/env': {
      env: {
        jwtSecret: 'test-secret',
        jwtExpire: '7d',
      },
    },
    '../src/utils/logger': {
      error() {},
    },
  }, async () => {
    const { login } = require('../src/controllers/authController');
    const req = {
      body: {
        email: 'member@example.com',
        password: 'SmokePass123',
      },
    };
    const res = createJsonResponse();

    await login(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.role, 'member');
    assert.equal(res.body.data.user.is_donor, false);
    assert.equal(res.cookies.length, 1);
    assert.equal(res.cookies[0].name, 'ptijs_auth');
    assert.equal(res.cookies[0].value, 'signed.jwt.token');
    assert.equal(res.cookies[0].options.httpOnly, true);
    assert.equal(passwordCompared, true);
    assert.deepEqual(lastJwtPayload, {
      id: 7,
      email: 'member@example.com',
      username: 'member7',
      role: 'member',
      full_name: 'Member Seven',
    });
  });

  delete require.cache[authControllerPath];
});

test('auth logout clears the auth cookie', async () => {
  const authControllerPath = require.resolve('../src/controllers/authController');
  delete require.cache[authControllerPath];

  await withMockedModules({
    '../src/config/database': {
      query: async () => [[]],
      getConnection: async () => ({
        query: async () => [[]],
        release() {},
        beginTransaction: async () => {},
        commit: async () => {},
        rollback: async () => {},
      }),
    },
    '../src/utils/logger': {
      error() {},
    },
    '../src/config/env': {
      env: {
        nodeEnv: 'test',
      },
    },
  }, async () => {
    const { logout } = require('../src/controllers/authController');
    const res = createJsonResponse();

    await logout({}, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.clearedCookies.length, 1);
    assert.equal(res.clearedCookies[0].name, 'ptijs_auth');
  });

  delete require.cache[authControllerPath];
});

test('attendance close session finalizes an active session and calls streak processing inside the transaction', async () => {
  let committed = false;
  let streakProcessed = false;
  let leaderPointsAwarded = 0;
  const attendanceControllerPath = require.resolve('../src/controllers/attendanceController');
  delete require.cache[attendanceControllerPath];

  const connection = {
    beginTransaction: async () => {},
    commit: async () => {
      committed = true;
    },
    rollback: async () => {},
    release() {},
    query: async (sql) => {
      if (sql.startsWith('SELECT id, status, session_date FROM attendance_sessions')) {
        return [[{ id: 12, status: 'active', session_date: '2026-03-28' }]];
      }

      if (sql.includes('FROM attendance_records ar')) {
        return [[
          { member_id: 101, attendance_type: 'on_time', check_in_method: 'manual', user_id: 1 },
          { member_id: 102, attendance_type: 'on_time', check_in_method: 'manual', user_id: 2 },
          { member_id: 103, attendance_type: 'late', check_in_method: 'qr', user_id: 3 },
        ]];
      }

      if (sql.startsWith('UPDATE attendance_sessions SET')) {
        return [{ affectedRows: 1 }];
      }

      throw new Error(`Unexpected transactional SQL: ${sql}`);
    },
  };

  await withMockedModules({
    '../src/config/database': {
      getConnection: async () => connection,
      query: async (sql) => {
        if (sql.startsWith('SELECT COUNT(*) as count FROM attendance_records')) {
          return [[{ count: 0 }]];
        }

        throw new Error(`Unexpected pool SQL: ${sql}`);
      },
    },
    '../src/controllers/servicePointsController': {
      earnPoints: async () => {
        leaderPointsAwarded += 1;
        return { success: true };
      },
    },
    '../src/services/attendanceAnalyticsService': {
      getOverview: async () => ({}),
    },
    '../src/services/sadhuStreakService': {
      processClosedSession: async () => {
        streakProcessed = true;
      },
    },
    '../src/config/env': {
      env: {
        apiUrl: 'http://localhost:5000',
      },
    },
    '../src/utils/logger': {
      error() {},
    },
  }, async () => {
    const attendanceController = require('../src/controllers/attendanceController');
    const req = {
      params: { session_id: '12' },
      body: {
        award_leader_points: true,
        leader_user_ids: [1, 2, 3],
        notes: 'Close smoke session',
      },
      user: { id: 99 },
    };
    const res = createJsonResponse();

    await attendanceController.closeSession(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.session_id, '12');
    assert.equal(res.body.data.leader_points_awarded, 3);
    assert.equal(committed, true);
    assert.equal(streakProcessed, true);
    assert.equal(leaderPointsAwarded, 3);
  });

  delete require.cache[attendanceControllerPath];
});

test('public top streak endpoint reads leaderboard without forcing a recompute pass', async () => {
  let recomputeCalls = 0;
  const sadhuStreakControllerPath = require.resolve('../src/controllers/sadhuStreakController');
  delete require.cache[sadhuStreakControllerPath];

  await withMockedModules({
    '../src/config/database': {
      query: async (sql, params) => {
        if (sql.includes('FROM sadhu_streaks ss')) {
          assert.deepEqual(params, [5]);
          return [[{
            user_id: 7,
            full_name: 'Member Seven',
            email: 'member7@example.com',
            current_streak: 4,
            longest_streak: 9,
            last_attendance_date: '2026-03-28',
            life_points_balance: 2,
          }]];
        }

        throw new Error(`Unexpected SQL in top streak test: ${sql}`);
      },
    },
    '../src/services/sadhuStreakService': {
      ensureSchema: async () => {},
      recomputeStreakRowsFromClosedSessions: async () => {
        recomputeCalls += 1;
      },
      getStreakColumns: async () => ({
        owner: 'user_id',
        current: 'current_streak',
        longest: 'longest_streak',
        lastAttendance: 'last_attendance_date',
        lifePoints: 'life_points_balance',
      }),
    },
  }, async () => {
    const sadhuStreakController = require('../src/controllers/sadhuStreakController');
    const req = {
      params: { limit: '5' },
      query: {},
    };
    const res = createJsonResponse();

    await sadhuStreakController.getTopStreaks(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(Array.isArray(res.body.data), true);
    assert.equal(recomputeCalls, 0);
  });

  delete require.cache[sadhuStreakControllerPath];
});

test('life point decision endpoints wrap service calls in a transaction for both use and decline flows', async () => {
  let commits = 0;
  const sadhuStreakControllerPath = require.resolve('../src/controllers/sadhuStreakController');
  delete require.cache[sadhuStreakControllerPath];

  const connection = {
    beginTransaction: async () => {},
    commit: async () => {
      commits += 1;
    },
    rollback: async () => {},
    release() {},
  };

  await withMockedModules({
    '../src/config/database': {
      getConnection: async () => connection,
    },
    '../src/services/sadhuStreakService': {
      useLifePoint: async (userId, missedSessionId) => ({
        user_id: userId,
        missed_session_id: missedSessionId,
        status: 'used',
      }),
      declineLifePoint: async (userId, missedSessionId) => ({
        user_id: userId,
        missed_session_id: missedSessionId,
        status: 'declined',
      }),
    },
  }, async () => {
    const sadhuStreakController = require('../src/controllers/sadhuStreakController');

    const useReq = {
      user: { id: 41 },
      body: { missed_session_id: 88 },
    };
    const useRes = createJsonResponse();
    await sadhuStreakController.useLifePoint(useReq, useRes);
    assert.equal(useRes.statusCode, 200);
    assert.equal(useRes.body.success, true);
    assert.equal(useRes.body.data.status, 'used');

    const declineReq = {
      user: { id: 41 },
      body: { missed_session_id: 88 },
    };
    const declineRes = createJsonResponse();
    await sadhuStreakController.declineLifePoint(declineReq, declineRes);
    assert.equal(declineRes.statusCode, 200);
    assert.equal(declineRes.body.success, true);
    assert.equal(declineRes.body.data.status, 'declined');
  });

  assert.equal(commits, 2);
  delete require.cache[sadhuStreakControllerPath];
});

test('admin user route remains fail-closed for non-admin callers', async () => {
  const roleMiddleware = require('../src/middlewares/roleMiddleware');
  const middleware = roleMiddleware(['admin']);
  const req = {
    user: {
      id: 5,
      role: 'member',
    },
  };
  const res = createJsonResponse();
  let nextCalled = false;

  middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /(only admin|hanya admin)/i);
});

test('user listing returns pagination metadata and respects total count', async () => {
  const userControllerPath = require.resolve('../src/controllers/userController');
  delete require.cache[userControllerPath];

  await withMockedModules({
    '../src/config/database': {
      query: async (sql, params) => {
        if (sql.startsWith('SELECT id, email, full_name, phone, role, is_donor, status, last_login_at, created_at FROM users')) {
          assert.equal(params.at(-2), 25);
          assert.equal(params.at(-1), 0);
          return [[{
            id: 1,
            email: 'admin@example.com',
            full_name: 'Admin',
            phone: '0812',
            role: 'admin',
            is_donor: 0,
            status: 'active',
          }]];
        }

        if (sql.startsWith('SELECT COUNT(*) AS total FROM users')) {
          return [[{ total: 41 }]];
        }

        throw new Error(`Unexpected SQL in user listing test: ${sql}`);
      },
    },
    '../src/utils/logger': {
      error() {},
    },
  }, async () => {
    const { getAllUsers } = require('../src/controllers/userController');
    const req = {
      query: {
        page: '1',
        limit: '25',
      },
      user: { id: 1, role: 'admin' },
    };
    const res = createJsonResponse();

    await getAllUsers(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.total, 41);
    assert.equal(res.body.data.page, 1);
    assert.equal(res.body.data.limit, 25);
    assert.equal(res.body.data.pages, 2);
    assert.equal(res.body.data.users.length, 1);
  });

  delete require.cache[userControllerPath];
});

test('monitoring summary returns aggregated system metrics with safe public fields', async () => {
  const monitoringControllerPath = require.resolve('../src/controllers/monitoringController');
  const monitoringServicePath = require.resolve('../src/services/monitoringService');
  delete require.cache[monitoringControllerPath];

  const monitoringService = require(monitoringServicePath);
  monitoringService.recordRequest({ path: '/api/auth/login', status: 401, durationMs: 15 });
  monitoringService.recordRequest({ path: '/api/admin/monitoring/summary', status: 200, durationMs: 35 });

  await withMockedModules({
    '../src/config/database': {
      pingDatabase: async () => true,
    },
    '../src/config/env': {
      env: {
        nodeEnv: 'production',
      },
    },
    '../src/utils/logger': {
      error() {},
    },
  }, async () => {
    const monitoringController = require('../src/controllers/monitoringController');
    const res = createJsonResponse();

    await monitoringController.getMonitoringSummary({}, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.database_status, 'connected');
    assert.equal(typeof res.body.data.total_requests_today, 'number');
    assert.equal(Array.isArray(res.body.data.request_daily), true);
    assert.equal(Array.isArray(res.body.data.login_daily), true);
    assert.equal(Array.isArray(res.body.data.endpoint_stats), true);
    assert.equal(typeof res.body.data.last_updated, 'string');
  });

  delete require.cache[monitoringControllerPath];
});
