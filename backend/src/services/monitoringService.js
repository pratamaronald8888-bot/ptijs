const os = require('os');
const systemLogService = require('./systemLogService');

const MAX_RECENT_ISSUES = 25;
const HISTORY_DAYS = 7;
const APP_TIMEZONE = 'Asia/Bangkok';

const state = {
  startedAt: Date.now(),
  days: new Map(),
  recentIssues: [],
};

const formatDateKey = (date = new Date()) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: APP_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(date);

const getHourInTimezone = (date = new Date()) => Number(
  new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(date)
);

const createEmptyHourlySeries = () => Array.from({ length: 24 }, (_, hour) => ({
  hour: `${String(hour).padStart(2, '0')}:00`,
  value: 0,
}));

const createDayBucket = (dayKey) => ({
  day: dayKey,
  requests: 0,
  errors: 0,
  failed_logins: 0,
  successful_logins: 0,
  response_time_total_ms: 0,
  response_time_count: 0,
  endpoint_counts: {},
  request_hourly: createEmptyHourlySeries(),
  error_hourly: createEmptyHourlySeries(),
  login_success_hourly: createEmptyHourlySeries(),
  login_failed_hourly: createEmptyHourlySeries(),
});

const getLogHour = (timestamp) => {
  const parsedDate = timestamp ? new Date(timestamp) : new Date();
  return getHourInTimezone(Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate);
};

const getDayBucket = (dayKey = formatDateKey()) => {
  if (!state.days.has(dayKey)) {
    state.days.set(dayKey, createDayBucket(dayKey));
  }

  return state.days.get(dayKey);
};

const pruneOldDays = () => {
  const dayKeys = [...state.days.keys()].sort();
  const removableCount = Math.max(0, dayKeys.length - HISTORY_DAYS);

  for (const dayKey of dayKeys.slice(0, removableCount)) {
    state.days.delete(dayKey);
  }
};

const pushRecentIssue = ({ category, endpoint, status, message, technical_message }) => {
  state.recentIssues.unshift({
    time: new Date().toISOString(),
    category,
    endpoint,
    status,
    message,
    technical_message,
  });

  if (state.recentIssues.length > MAX_RECENT_ISSUES) {
    state.recentIssues.length = MAX_RECENT_ISSUES;
  }
};

const toReadableEndpoint = (path) => String(path || '/').split('?')[0] || '/';

const getIssueCategory = (endpoint) => {
  const normalizedEndpoint = String(endpoint || '').toLowerCase();

  if (normalizedEndpoint.includes('/auth/login')) {
    return 'Autentikasi';
  }

  if (normalizedEndpoint.includes('upload')) {
    return 'Upload';
  }

  if (normalizedEndpoint.includes('/attendance')) {
    return 'Kehadiran';
  }

  if (normalizedEndpoint.includes('/donor') || normalizedEndpoint.includes('/donation')) {
    return 'Donasi';
  }

  return 'Sistem';
};

const getIssueMessage = (endpoint, status) => {
  const normalizedEndpoint = String(endpoint || '').toLowerCase();

  if (normalizedEndpoint.includes('/auth/login')) {
    return status >= 500 ? 'Ada gangguan pada proses login.' : 'Ada percobaan login yang gagal.';
  }

  if (normalizedEndpoint.includes('upload')) {
    return status >= 500 ? 'Upload file gagal diproses.' : 'Ada kendala saat memeriksa file yang diunggah.';
  }

  if (normalizedEndpoint.includes('/attendance')) {
    return 'Ada kendala pada data kehadiran.';
  }

  if (status >= 500) {
    return 'Sistem sedang mengalami gangguan dan perlu diperiksa.';
  }

  if (status >= 400) {
    return 'Ada permintaan yang tidak berhasil diproses.';
  }

  return 'Ada kondisi yang perlu diperhatikan.';
};

const round = (value, digits = 1) => {
  const factor = 10 ** digits;
  return Math.round((Number(value || 0) + Number.EPSILON) * factor) / factor;
};

const applyRequestMetrics = ({ path, status, durationMs, timestamp }) => {
  const parsedDate = timestamp ? new Date(timestamp) : new Date();
  const safeDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
  const bucket = getDayBucket(systemLogService.formatDateKey(safeDate));
  const endpoint = toReadableEndpoint(path);
  const hour = getLogHour(safeDate.toISOString());

  bucket.requests += 1;
  bucket.endpoint_counts[endpoint] = Number(bucket.endpoint_counts[endpoint] || 0) + 1;
  bucket.request_hourly[hour].value += 1;

  if (Number.isFinite(durationMs)) {
    bucket.response_time_total_ms += Number(durationMs);
    bucket.response_time_count += 1;
  }

  if (endpoint.includes('/auth/login')) {
    if (status >= 200 && status < 400) {
      bucket.successful_logins += 1;
      bucket.login_success_hourly[hour].value += 1;
    } else {
      bucket.failed_logins += 1;
      bucket.login_failed_hourly[hour].value += 1;
    }
  }

  if (status >= 500) {
    bucket.errors += 1;
    bucket.error_hourly[hour].value += 1;
  }
};

const addRecentIssue = ({ category, endpoint, status, message, technicalMessage, timestamp }) => {
  state.recentIssues.unshift({
    time: timestamp || new Date().toISOString(),
    category: category || getIssueCategory(endpoint),
    endpoint: toReadableEndpoint(endpoint),
    status: Number(status || 0),
    message: message || getIssueMessage(endpoint, status),
    technical_message: technicalMessage || null,
  });

  if (state.recentIssues.length > MAX_RECENT_ISSUES) {
    state.recentIssues.length = MAX_RECENT_ISSUES;
  }
};

const persistIssue = ({ category, endpoint, status, message, technicalMessage, timestamp }) => {
  systemLogService.appendEntry({
    type: 'issue',
    level: status >= 500 ? 'error' : 'warning',
    endpoint: toReadableEndpoint(endpoint),
    message: message || getIssueMessage(endpoint, status),
    detail: technicalMessage || null,
    category: category || getIssueCategory(endpoint),
    status: Number(status || 0),
    timestamp: timestamp || new Date().toISOString(),
  });
};

const recordRequest = ({ path, status, durationMs }) => {
  const endpoint = toReadableEndpoint(path);
  const timestamp = new Date().toISOString();

  applyRequestMetrics({ path, status, durationMs, timestamp });

  systemLogService.appendEntry({
    type: 'request',
    level: status >= 500 ? 'error' : status >= 400 ? 'warning' : 'info',
    endpoint,
    message: status >= 500
      ? 'Request selesai dengan gangguan server.'
      : status >= 400
        ? 'Request selesai dengan kendala pada permintaan.'
        : 'Request berhasil diproses.',
    detail: {
      status: Number(status || 0),
      duration_ms: round(durationMs, 1),
    },
    status: Number(status || 0),
    duration_ms: round(durationMs, 1),
    timestamp,
  });

  if (endpoint.includes('/auth/login') && Number(status || 0) >= 400) {
    const issue = {
      category: 'Autentikasi',
      endpoint,
      status,
      message: getIssueMessage(endpoint, status),
      timestamp,
    };
    addRecentIssue(issue);
    persistIssue(issue);
  } else if (Number(status || 0) >= 500) {
    const issue = {
      category: getIssueCategory(endpoint),
      endpoint,
      status,
      message: getIssueMessage(endpoint, status),
      timestamp,
    };
    addRecentIssue(issue);
    persistIssue(issue);
  }

  pruneOldDays();
};

const recordIssue = ({ category, endpoint, status, message, technicalMessage }) => {
  const issue = {
    category: category || getIssueCategory(endpoint),
    endpoint: toReadableEndpoint(endpoint),
    status: Number(status || 0),
    message: message || getIssueMessage(endpoint, status),
    technicalMessage: technicalMessage || null,
    timestamp: new Date().toISOString(),
  };

  addRecentIssue(issue);
  persistIssue(issue);
};

const getHistoryDays = () => {
  pruneOldDays();
  const today = new Date();
  const days = [];

  for (let offset = HISTORY_DAYS - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    const dayKey = formatDateKey(date);
    const bucket = getDayBucket(dayKey);

    days.push({
      day: dayKey,
      requests: bucket.requests,
      errors: bucket.errors,
      failed_logins: bucket.failed_logins,
      successful_logins: bucket.successful_logins,
    });
  }

  return days;
};

const getEndpointStats = () => {
  const bucket = getDayBucket();

  return Object.entries(bucket.endpoint_counts)
    .map(([endpoint, total]) => ({
      endpoint,
      total_requests: Number(total || 0),
    }))
    .sort((left, right) => right.total_requests - left.total_requests)
    .slice(0, 10);
};

const getSummary = ({ databaseConnected }) => {
  const bucket = getDayBucket();
  const averageResponseTime = bucket.response_time_count > 0
    ? round(bucket.response_time_total_ms / bucket.response_time_count, 1)
    : 0;

  return {
    backend_status: databaseConnected ? 'aktif' : 'bermasalah',
    database_status: databaseConnected ? 'connected' : 'disconnected',
    uptime_seconds: Math.round((Date.now() - state.startedAt) / 1000),
    total_requests_today: bucket.requests,
    total_errors_today: bucket.errors,
    failed_logins_today: bucket.failed_logins,
    successful_logins_today: bucket.successful_logins,
    average_response_time_ms: averageResponseTime,
    average_response_time_label: `${averageResponseTime.toFixed(1)} ms`,
    endpoint_stats: getEndpointStats(),
    request_daily: getHistoryDays().map((item) => ({
      day: item.day,
      value: item.requests,
    })),
    error_daily: getHistoryDays().map((item) => ({
      day: item.day,
      value: item.errors,
    })),
    login_daily: getHistoryDays().map((item) => ({
      day: item.day,
      success: item.successful_logins,
      failed: item.failed_logins,
    })),
    request_hourly: bucket.request_hourly,
    error_hourly: bucket.error_hourly,
    login_hourly: bucket.request_hourly.map((item, index) => ({
      hour: item.hour,
      success: bucket.login_success_hourly[index].value,
      failed: bucket.login_failed_hourly[index].value,
    })),
    last_updated: new Date().toISOString(),
  };
};

const getRecentIssues = () => state.recentIssues.map((issue) => ({
  time: issue.time,
  category: issue.category,
  endpoint: issue.endpoint,
  status: issue.status,
  message: issue.message,
}));

const getHealth = ({ databaseConnected, environment }) => {
  const memory = process.memoryUsage();
  const loadAverage = typeof os.loadavg === 'function' ? os.loadavg() : [0, 0, 0];

  return {
    backend_running: true,
    database_connected: Boolean(databaseConnected),
    timestamp: new Date().toISOString(),
    environment,
    memory_usage: {
      rss_mb: round(memory.rss / 1024 / 1024, 1),
      heap_used_mb: round(memory.heapUsed / 1024 / 1024, 1),
      heap_total_mb: round(memory.heapTotal / 1024 / 1024, 1),
    },
    cpu_usage: {
      load_average_1m: round(loadAverage[0], 2),
      load_average_5m: round(loadAverage[1], 2),
      cpu_count: os.cpus()?.length || 0,
    },
    uptime_seconds: Math.round((Date.now() - state.startedAt) / 1000),
  };
};

const bootstrapFromPersistentLogs = () => {
  const entries = systemLogService.readRecentEntriesSync({ days: HISTORY_DAYS });

  for (const entry of entries) {
    if (entry?.type === 'request') {
      applyRequestMetrics({
        path: entry.endpoint,
        status: Number(entry.status || 0),
        durationMs: Number(entry.duration_ms || 0),
        timestamp: entry.timestamp,
      });
      continue;
    }

    if (entry?.type === 'issue') {
      addRecentIssue({
        category: entry.category,
        endpoint: entry.endpoint,
        status: Number(entry.status || 0),
        message: entry.message,
        technicalMessage: entry.detail,
        timestamp: entry.timestamp,
      });
    }
  }

  pruneOldDays();
};

bootstrapFromPersistentLogs();

module.exports = {
  recordRequest,
  recordIssue,
  getSummary,
  getRecentIssues,
  getHealth,
};
