import process from 'node:process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');

const loadEnvFile = (filePath) => {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/u)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const separatorIndex = trimmed.indexOf('=');
    if (separatorIndex <= 0) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
};

loadEnvFile(path.join(repoRoot, '.env'));

const trimTrailingSlash = (value) => value.replace(/\/+$/, '');

const apiBase = trimTrailingSlash(
  process.env.SMOKE_API_URL ||
    process.env.API_URL ||
    process.env.VITE_API_URL ||
    'http://localhost:5001',
);

const frontendBase = trimTrailingSlash(
  process.env.SMOKE_FRONTEND_URL || process.env.FRONTEND_URL || 'http://localhost:8080',
);

const uniqueSuffix = randomUUID().replace(/-/g, '').slice(0, 12);
const numericSuffix = String(Date.now()).slice(-8);
const email = `smoke.${uniqueSuffix}@example.test`;
const password = 'SmokePass123';
const adminEmail = (process.env.SMOKE_ADMIN_EMAIL || '').trim();
const adminPassword = (process.env.SMOKE_ADMIN_PASSWORD || '').trim();
const today = new Date();
const analyticsEndDate = today.toISOString().slice(0, 10);
const analyticsStartDate = new Date(today.getTime() - (29 * 24 * 60 * 60 * 1000))
  .toISOString()
  .slice(0, 10);

const log = (message) => {
  process.stdout.write(`${message}\n`);
};

const fail = (message) => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const extractCookieHeader = (response) => {
  const headerValues =
    typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [];
  const normalizedValues = headerValues.length > 0
    ? headerValues
    : (response.headers.get('set-cookie') ? [response.headers.get('set-cookie')] : []);

  if (normalizedValues.length === 0) {
    return '';
  }

  return normalizedValues
    .flatMap((headerValue) => headerValue.split(/,(?=\s*[^;=]+=[^;]+)/))
    .map((cookiePart) => cookiePart.split(';', 1)[0].trim())
    .filter(Boolean)
    .join('; ');
};

const fetchJson = async (url, options = {}) => {
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  return { response, data };
};

const formatDetails = (details) => {
  if (!details) {
    return '';
  }

  if (typeof details === 'string') {
    return ` (${details})`;
  }

  return ` (${JSON.stringify(details)})`;
};

const expect = (condition, message, details = null) => {
  if (!condition) {
    fail(`FAIL: ${message}${formatDetails(details)}`);
  }
};

const main = async () => {
  log(`Smoke target API: ${apiBase}`);
  log(`Smoke target frontend: ${frontendBase}`);

  const directHealth = await fetchJson(`${apiBase}/health`);
  expect(directHealth.response.status === 200, 'direct /health must return 200');
  expect(
    Boolean(directHealth.response.headers.get('x-request-id')),
    'direct /health must include X-Request-Id',
  );
  log('PASS: direct backend healthcheck responded with X-Request-Id');

  const apiHealth = await fetchJson(`${apiBase}/api/health`);
  expect(apiHealth.response.status === 200, 'direct /api/health must return 200');
  expect(
    Boolean(apiHealth.response.headers.get('x-request-id')),
    'direct /api/health must include X-Request-Id',
  );
  log('PASS: direct backend /api/health alias responded with X-Request-Id');

  const frontendHealth = await fetchJson(`${frontendBase}/api/health`);
  expect(frontendHealth.response.status === 200, 'frontend proxy /api/health must return 200');
  log('PASS: frontend proxy reaches backend health endpoint');

  const registerPayload = {
    full_name: `Smoke User ${uniqueSuffix}`,
    username: `smoke_${uniqueSuffix}`,
    email,
    phone: `0812${numericSuffix}`,
    date_of_birth: '2000-01-01',
    password,
    confirmPassword: password,
    role: 'admin',
    is_donor: true,
  };

  const registerResponse = await fetchJson(`${apiBase}/api/auth/register`, {
    method: 'POST',
    body: JSON.stringify(registerPayload),
  });

  expect(registerResponse.response.status === 201, 'register must return 201', {
    status: registerResponse.response.status,
    body: registerResponse.data,
  });
  expect(registerResponse.data?.data?.user?.role === 'member', 'public register must force role=member', registerResponse.data);
  expect(registerResponse.data?.data?.user?.is_donor === false, 'public register must force is_donor=false', registerResponse.data);
  log('PASS: public registration cannot self-assign admin or donor');

  const loginResponse = await fetchJson(`${apiBase}/api/auth/login`, {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
    }),
  });

  expect(loginResponse.response.status === 200, 'login must return 200', {
    status: loginResponse.response.status,
    body: loginResponse.data,
  });

  const memberCookie = extractCookieHeader(loginResponse.response);
  const currentUserId = loginResponse.data?.data?.user?.id;

  expect(memberCookie.includes('ptijs_auth='), 'login must set an auth cookie', {
    headers: Object.fromEntries(loginResponse.response.headers.entries()),
  });
  expect(Number.isInteger(currentUserId), 'login must return a numeric user id');
  log('PASS: login returned a usable auth cookie');

  const foreignUserId = currentUserId === 1 ? 2 : 1;
  const foreignProfile = await fetchJson(`${apiBase}/api/users/${foreignUserId}`, {
    headers: {
      Cookie: memberCookie,
    },
  });

  expect(foreignProfile.response.status === 403, 'member must get 403 on foreign profile access', {
    status: foreignProfile.response.status,
    body: foreignProfile.data,
  });
  log('PASS: member cannot access another user profile');

  const frontendAnnouncements = await fetchJson(`${frontendBase}/api/announcements`);
  expect(frontendAnnouncements.response.status === 200, 'frontend proxy /api/announcements must return 200');
  log('PASS: frontend proxy reaches public announcements API');

  const directDhammapadaChapters = await fetchJson(`${apiBase}/api/dhammapada/chapters`);
  expect(directDhammapadaChapters.response.status === 200, 'direct Dhammapada chapters API must return 200', {
    status: directDhammapadaChapters.response.status,
    body: directDhammapadaChapters.data,
  });
  expect(Array.isArray(directDhammapadaChapters.data?.data?.chapters), 'Dhammapada chapters API must include chapters array');
  log('PASS: direct Dhammapada chapters API is reachable');

  const frontendDhammapadaChapters = await fetchJson(`${frontendBase}/api/dhammapada/chapters`);
  expect(frontendDhammapadaChapters.response.status === 200, 'frontend proxy Dhammapada chapters API must return 200', {
    status: frontendDhammapadaChapters.response.status,
    body: frontendDhammapadaChapters.data,
  });
  expect(Array.isArray(frontendDhammapadaChapters.data?.data?.chapters), 'frontend proxy Dhammapada response must include chapters array');
  log('PASS: frontend proxy reaches Dhammapada chapters API');

  if (adminEmail && adminPassword) {
    const adminLoginResponse = await fetchJson(`${apiBase}/api/auth/login`, {
      method: 'POST',
      body: JSON.stringify({
        email: adminEmail,
        password: adminPassword,
      }),
    });

    expect(adminLoginResponse.response.status === 200, 'admin login must return 200', {
      status: adminLoginResponse.response.status,
      body: adminLoginResponse.data,
      hint: 'Pastikan SMOKE_ADMIN_EMAIL / SMOKE_ADMIN_PASSWORD sesuai dengan akun admin aktif di database.',
    });

    const adminCookie = extractCookieHeader(adminLoginResponse.response);
    expect(adminCookie.includes('ptijs_auth='), 'admin login must set an auth cookie', {
      headers: Object.fromEntries(adminLoginResponse.response.headers.entries()),
    });
    log('PASS: admin login returned a usable auth cookie');

    const adminUsersResponse = await fetchJson(`${apiBase}/api/users?limit=5`, {
      headers: {
        Cookie: adminCookie,
      },
    });
    expect(adminUsersResponse.response.status === 200, 'admin protected users route must return 200');
    log('PASS: admin protected route is reachable with admin token');

    const monitoringSummaryResponse = await fetchJson(`${apiBase}/api/admin/monitoring/summary`, {
      headers: {
        Cookie: adminCookie,
      },
    });
    expect(monitoringSummaryResponse.response.status === 200, 'admin monitoring summary must return 200', {
      status: monitoringSummaryResponse.response.status,
      body: monitoringSummaryResponse.data,
    });
    expect(typeof monitoringSummaryResponse.data?.data?.total_requests_today === 'number', 'monitoring summary must include total_requests_today');
    log('PASS: admin monitoring summary is reachable and shaped correctly');

    const monitoringHealthResponse = await fetchJson(`${apiBase}/api/admin/monitoring/health`, {
      headers: {
        Cookie: adminCookie,
      },
    });
    expect(monitoringHealthResponse.response.status === 200, 'admin monitoring health must return 200', {
      status: monitoringHealthResponse.response.status,
      body: monitoringHealthResponse.data,
    });
    expect(monitoringHealthResponse.data?.data?.backend_running === true, 'monitoring health must report backend_running=true');
    log('PASS: admin monitoring health endpoint is reachable');

    const monitoringIssuesResponse = await fetchJson(`${apiBase}/api/admin/monitoring/recent-issues`, {
      headers: {
        Cookie: adminCookie,
      },
    });
    expect(monitoringIssuesResponse.response.status === 200, 'admin monitoring recent issues must return 200', {
      status: monitoringIssuesResponse.response.status,
      body: monitoringIssuesResponse.data,
    });
    expect(Array.isArray(monitoringIssuesResponse.data?.data?.issues), 'monitoring recent issues must include issues array');
    log('PASS: admin monitoring recent issues endpoint is reachable');

    const attendanceAnalyticsResponse = await fetchJson(
      `${apiBase}/api/attendance/analytics/overview?start_date=${analyticsStartDate}&end_date=${analyticsEndDate}`,
      {
      headers: {
        Cookie: adminCookie,
      },
      }
    );
    expect(attendanceAnalyticsResponse.response.status === 200, 'attendance analytics overview must return 200', {
      status: attendanceAnalyticsResponse.response.status,
      body: attendanceAnalyticsResponse.data,
    });
    expect(Array.isArray(attendanceAnalyticsResponse.data?.data?.trend), 'attendance analytics overview must include trend array');
    log('PASS: attendance analytics overview is reachable');

    const sadhuStreakResponse = await fetchJson(`${apiBase}/api/streaks?limit=5`, {
      headers: {
        Cookie: adminCookie,
      },
    });
    expect(sadhuStreakResponse.response.status === 200, 'admin sadhu streak list must return 200', {
      status: sadhuStreakResponse.response.status,
      body: sadhuStreakResponse.data,
    });
    expect(Array.isArray(sadhuStreakResponse.data?.data), 'sadhu streak list must include data array');
    log('PASS: admin sadhu streak list is reachable');

    const sessionDate = new Date().toISOString().slice(0, 10);
    const startSessionResponse = await fetchJson(`${apiBase}/api/attendance/sessions/start`, {
      method: 'POST',
      headers: {
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        session_date: sessionDate,
        session_type: 'kebaktian',
        cutoff_time: '19:00',
        end_time: '20:00',
        notes: `Smoke session ${uniqueSuffix}`,
      }),
    });

    expect(startSessionResponse.response.status === 201, 'admin must be able to start an attendance session', {
      status: startSessionResponse.response.status,
      body: startSessionResponse.data,
    });

    const sessionId = startSessionResponse.data?.data?.session?.id;
    expect(Number.isInteger(sessionId), 'started attendance session must return a numeric id');
    log('PASS: admin attendance session can be started');

    const closeSessionResponse = await fetchJson(`${apiBase}/api/attendance/sessions/${sessionId}/close`, {
      method: 'PUT',
      headers: {
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        notes: 'Smoke close session',
      }),
    });

    expect(closeSessionResponse.response.status === 200, 'admin must be able to close the started attendance session', {
      status: closeSessionResponse.response.status,
      body: closeSessionResponse.data,
    });
    log('PASS: admin attendance session can be closed safely');
  } else {
    log('SKIP: admin smoke flow skipped because SMOKE_ADMIN_EMAIL / SMOKE_ADMIN_PASSWORD are not set');
  }

  log('Smoke runtime checks completed successfully.');
};

main().catch((error) => {
  fail(`FAIL: smoke runtime script crashed: ${error instanceof Error ? error.message : String(error)}`);
});
