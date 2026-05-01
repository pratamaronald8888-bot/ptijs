const db = require('../config/database');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_GROUP_BY = new Set(['day', 'week', 'month']);

const getAttendanceColumns = async () => ({
  sessionType: 'session_type',
  sessionIdFk: 'session_id',
  attendanceType: 'attendance_type',
  adminOverrideType: 'admin_override_type',
  recordedAt: 'recorded_at',
});

const getStreakColumns = async () => ({
  owner: 'member_id',
  current: 'current_streak',
  longest: 'longest_streak',
});

const isValidDateOnly = (value) => DATE_REGEX.test(String(value || ''));

const normalizeDateOnly = (value) => {
  if (!value) {
    return '';
  }

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return '';
    }

    return value.toISOString().slice(0, 10);
  }

  return String(value).slice(0, 10);
};

const parseDateUtc = (value) => {
  const normalized = normalizeDateOnly(value);
  const [year, month, day] = normalized.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};

const addDays = (value, amount) => {
  const date = parseDateUtc(value);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
};

const addMonths = (value, amount) => {
  const date = parseDateUtc(value);
  date.setUTCMonth(date.getUTCMonth() + amount, 1);
  return date.toISOString().slice(0, 10);
};

const getInclusiveDaySpan = (startDate, endDate) => {
  const start = parseDateUtc(startDate);
  const end = parseDateUtc(endDate);
  return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
};

const getPeriodStartDate = (value, groupBy) => {
  if (groupBy === 'week') {
    const date = parseDateUtc(value);
    const weekday = date.getUTCDay();
    const normalizedWeekday = weekday === 0 ? 6 : weekday - 1;
    date.setUTCDate(date.getUTCDate() - normalizedWeekday);
    return date.toISOString().slice(0, 10);
  }

  if (groupBy === 'month') {
    const date = parseDateUtc(value);
    date.setUTCDate(1);
    return date.toISOString().slice(0, 10);
  }

  return normalizeDateOnly(value);
};

const getNextPeriodStartDate = (value, groupBy) => {
  if (groupBy === 'week') {
    return addDays(value, 7);
  }

  if (groupBy === 'month') {
    return addMonths(value, 1);
  }

  return addDays(value, 1);
};

const buildFilterClause = (filters) => {
  const clauses = ['s.session_date BETWEEN ? AND ?', "s.status <> 'cancelled'"];
  const params = [filters.startDate, filters.endDate];

  if (filters.sessionId) {
    clauses.push('s.id = ?');
    params.push(filters.sessionId);
  }

  return {
    sql: clauses.join(' AND '),
    params,
  };
};

const attendedCaseSql = (attendanceTypeColumn) =>
  `CASE WHEN LOWER(COALESCE(ar.${attendanceTypeColumn}, '')) = 'absent' THEN 0 ELSE 1 END`;

const onTimeCaseSql = (attendanceTypeColumn) =>
  `CASE
     WHEN LOWER(COALESCE(ar.${attendanceTypeColumn}, '')) = 'absent' THEN NULL
     WHEN LOWER(COALESCE(ar.${attendanceTypeColumn}, '')) = 'late' THEN 0
     ELSE 1
   END`;

const formatTimeFromSeconds = (seconds) => {
  if (!Number.isFinite(seconds)) {
    return null;
  }

  const normalized = Math.round(seconds);
  const hours = String(Math.floor(normalized / 3600) % 24).padStart(2, '0');
  const minutes = String(Math.floor((normalized % 3600) / 60)).padStart(2, '0');
  return `${hours}:${minutes}`;
};

const formatTimeForDisplay = (value) => {
  if (!value) {
    return '-';
  }

  const [hours, minutes] = String(value).split(':').map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) {
    return value;
  }

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

const formatPercent = (value) => `${Number(value || 0).toFixed(1)}%`;

const formatTrendLabel = (groupBy, value) => {
  if (!value) {
    return '-';
  }

  const date = parseDateUtc(value);

  if (groupBy === 'month') {
    return new Intl.DateTimeFormat('id-ID', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  }

  if (groupBy === 'week') {
    const weekEnd = addDays(value, 6);
    const startLabel = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      timeZone: 'UTC',
    }).format(date);
    const endLabel = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      timeZone: 'UTC',
    }).format(parseDateUtc(weekEnd));
    return `${startLabel} - ${endLabel}`;
  }

  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
};

const getBucketLabel = (bucketIndex) => {
  const startMinutes = bucketIndex * 30;
  const endMinutes = startMinutes + 29;
  const startHours = String(Math.floor(startMinutes / 60)).padStart(2, '0');
  const startMins = String(startMinutes % 60).padStart(2, '0');
  const endHours = String(Math.floor(endMinutes / 60)).padStart(2, '0');
  const endMins = String(endMinutes % 60).padStart(2, '0');
  return `${startHours}:${startMins}-${endHours}:${endMins}`;
};

const roundNumber = (value, digits = 1) => {
  const factor = 10 ** digits;
  return Math.round((Number(value || 0) + Number.EPSILON) * factor) / factor;
};

const getComparison = (currentValue, previousValue, suffix = '') => {
  if (!Number.isFinite(currentValue) || !Number.isFinite(previousValue)) {
    return {
      current: currentValue,
      previous: previousValue,
      delta: null,
      change_percent: null,
      direction: 'flat',
      label: 'Tidak ada pembanding',
    };
  }

  const delta = currentValue - previousValue;
  const changePercent = previousValue === 0
    ? (currentValue === 0 ? 0 : 100)
    : (delta / previousValue) * 100;
  const direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  const absPercent = Math.abs(roundNumber(changePercent, 1));

  return {
    current: currentValue,
    previous: previousValue,
    delta: roundNumber(delta, 1),
    change_percent: roundNumber(changePercent, 1),
    direction,
    label:
      direction === 'flat'
        ? `Stabil vs periode sebelumnya${suffix}`
        : `${direction === 'up' ? 'Naik' : 'Turun'} ${absPercent}% vs periode sebelumnya${suffix}`,
  };
};

const validateAndNormalizeFilters = (query = {}) => {
  const startDate = normalizeDateOnly(query.start_date);
  const endDate = normalizeDateOnly(query.end_date);
  const groupBy = VALID_GROUP_BY.has(query.group_by) ? query.group_by : 'day';
  const sessionId = query.session_id ? Number.parseInt(query.session_id, 10) : null;

  if (!isValidDateOnly(startDate) || !isValidDateOnly(endDate)) {
    const error = new Error('start_date and end_date must use YYYY-MM-DD format');
    error.statusCode = 400;
    throw error;
  }

  if (parseDateUtc(startDate) > parseDateUtc(endDate)) {
    const error = new Error('start_date must be earlier than or equal to end_date');
    error.statusCode = 400;
    throw error;
  }

  if (getInclusiveDaySpan(startDate, endDate) > 366) {
    const error = new Error('Date range must not exceed 366 days');
    error.statusCode = 400;
    throw error;
  }

  if (query.session_id && (!Number.isInteger(sessionId) || sessionId <= 0)) {
    const error = new Error('session_id must be a positive integer');
    error.statusCode = 400;
    throw error;
  }

  return {
    startDate,
    endDate,
    sessionId,
    groupBy,
  };
};

const getSessionPeriodExpression = (groupBy) => {
  if (groupBy === 'week') {
    return 'DATE_SUB(s.session_date, INTERVAL WEEKDAY(s.session_date) DAY)';
  }

  if (groupBy === 'month') {
    return "DATE_FORMAT(s.session_date, '%Y-%m-01')";
  }

  return 's.session_date';
};

const buildInsightItems = ({ summary, topBucket, peakSession, topMember, filters }) => {
  const items = [];

  if (topBucket?.count > 0) {
    items.push(`Mayoritas peserta datang antara ${topBucket.label}.`);
  }

  if (summary.comparison?.total_attendance?.change_percent !== null) {
    items.push(summary.comparison.total_attendance.label + '.');
  }

  if (peakSession?.total_attendance > 0) {
    items.push(`Sesi paling ramai terjadi pada ${peakSession.session_label} dengan ${peakSession.total_attendance} kehadiran.`);
  }

  if (summary.on_time_rate > 0) {
    items.push(`Tingkat datang tepat waktu untuk periode ${filters.startDate} sampai ${filters.endDate} adalah ${formatPercent(summary.on_time_rate)}.`);
  }

  if (topMember?.total_attendance > 0) {
    items.push(`${topMember.full_name} menjadi member paling konsisten hadir dengan ${topMember.total_attendance} kehadiran.`);
  }

  return items.slice(0, 4);
};

const getOverview = async (rawFilters = {}) => {
  const filters = validateAndNormalizeFilters(rawFilters);
  const columns = await getAttendanceColumns();
  const streakColumns = await getStreakColumns();

  if (!columns.sessionIdFk || !columns.attendanceType || !columns.recordedAt || !columns.sessionType) {
    const error = new Error('Attendance analytics schema is not supported');
    error.statusCode = 500;
    throw error;
  }

  const where = buildFilterClause(filters);
  const effectiveAttendanceExpression = columns.adminOverrideType
    ? `COALESCE(ar.${columns.adminOverrideType}, ar.${columns.attendanceType})`
    : `ar.${columns.attendanceType}`;
  const attendedCase = attendedCaseSql(`effective_attendance_type`);
  const onTimeCase = onTimeCaseSql(`effective_attendance_type`);
  const periodExpression = getSessionPeriodExpression(filters.groupBy);
  const durationDays = getInclusiveDaySpan(filters.startDate, filters.endDate);
  const previousStartDate = addDays(filters.startDate, -durationDays);
  const previousEndDate = addDays(filters.startDate, -1);
  const comparisonFilters = {
    startDate: previousStartDate,
    endDate: previousEndDate,
    sessionId: null,
  };
  const comparisonWhere = buildFilterClause(comparisonFilters);

  const sessionLabelSelect = `CONCAT(
    DATE_FORMAT(s.session_date, '%d %b %Y'),
    ' - ',
    COALESCE(s.${columns.sessionType}, 'session')
  )`;

  const streakJoin = streakColumns.owner && streakColumns.current && streakColumns.longest
    ? streakColumns.owner === 'member_id'
      ? `LEFT JOIN sadhu_streaks ss ON ss.member_id = mp.id`
      : `LEFT JOIN sadhu_streaks ss ON ss.user_id = COALESCE(mp.user_id, ar.member_id)`
    : '';

  const streakCurrentSelect = streakColumns.current ? `COALESCE(MAX(ss.${streakColumns.current}), 0)` : '0';
  const streakLongestSelect = streakColumns.longest ? `COALESCE(MAX(ss.${streakColumns.longest}), 0)` : '0';

  const [
    summaryRows,
    sessionCountRows,
    trendRows,
    arrivalDistributionRows,
    topMembersRows,
    peakSessionRows,
    sessionOptionsRows,
    comparisonSummaryRows,
    comparisonSessionCountRows,
  ] = await Promise.all([
    db.query(
      `SELECT
         COUNT(*) AS total_attendance,
         COUNT(DISTINCT COALESCE(mp.user_id, ar.member_id)) AS unique_attendees,
         AVG(CASE WHEN ${attendedCase} = 1 THEN TIME_TO_SEC(TIME(ar.${columns.recordedAt})) END) AS average_arrival_seconds,
         SUM(CASE WHEN ${onTimeCase} = 1 THEN 1 ELSE 0 END) AS on_time_count,
         SUM(CASE WHEN ${onTimeCase} = 0 THEN 1 ELSE 0 END) AS late_count
       FROM attendance_records ar
       JOIN attendance_sessions s ON s.id = ar.${columns.sessionIdFk}
       LEFT JOIN member_profiles mp ON mp.id = ar.member_id
       WHERE ${where.sql}
         AND ${attendedCase} = 1`
        .replaceAll('ar.effective_attendance_type', effectiveAttendanceExpression),
      where.params
    ),
    db.query(
      `SELECT COUNT(*) AS total_sessions
       FROM attendance_sessions s
       WHERE ${where.sql}`,
      where.params
    ),
    db.query(
      `SELECT
         ${periodExpression} AS period_start,
         SUM(CASE WHEN ${attendedCase} = 1 THEN 1 ELSE 0 END) AS total_attendance,
         COUNT(DISTINCT CASE WHEN ${attendedCase} = 1 THEN COALESCE(mp.user_id, ar.member_id) END) AS unique_attendees
       FROM attendance_sessions s
       LEFT JOIN attendance_records ar ON s.id = ar.${columns.sessionIdFk}
       LEFT JOIN member_profiles mp ON mp.id = ar.member_id
       WHERE ${where.sql}
       GROUP BY ${periodExpression}
       ORDER BY MIN(s.session_date) ASC`
        .replaceAll('ar.effective_attendance_type', effectiveAttendanceExpression),
      where.params
    ),
    db.query(
      `SELECT
         FLOOR((HOUR(ar.${columns.recordedAt}) * 60 + MINUTE(ar.${columns.recordedAt})) / 30) AS bucket_index,
         COUNT(*) AS total_attendance
       FROM attendance_records ar
       JOIN attendance_sessions s ON s.id = ar.${columns.sessionIdFk}
       WHERE ${where.sql} AND ${attendedCase} = 1
       GROUP BY bucket_index
       ORDER BY bucket_index ASC`
        .replaceAll('ar.effective_attendance_type', effectiveAttendanceExpression),
      where.params
    ),
    db.query(
      `SELECT
         COALESCE(u.full_name, mp.full_name, CONCAT('Member #', ar.member_id)) AS full_name,
         COALESCE(u.email, '') AS email,
         COUNT(*) AS total_attendance,
         ${streakCurrentSelect} AS current_streak,
         ${streakLongestSelect} AS longest_streak,
         AVG(TIME_TO_SEC(TIME(ar.${columns.recordedAt}))) AS average_arrival_seconds
       FROM attendance_records ar
       JOIN attendance_sessions s ON s.id = ar.${columns.sessionIdFk}
       LEFT JOIN member_profiles mp ON mp.id = ar.member_id
       LEFT JOIN users u ON u.id = mp.user_id
       ${streakJoin}
       WHERE ${where.sql} AND ${attendedCase} = 1
       GROUP BY ar.member_id, COALESCE(u.full_name, mp.full_name, CONCAT('Member #', ar.member_id)), COALESCE(u.email, '')
       ORDER BY total_attendance DESC, current_streak DESC, average_arrival_seconds ASC
       LIMIT 10`
        .replaceAll('ar.effective_attendance_type', effectiveAttendanceExpression),
      where.params
    ),
    db.query(
      `SELECT
         s.id,
         s.session_date,
         s.${columns.sessionType} AS session_type,
         ${sessionLabelSelect} AS session_label,
         COUNT(*) AS total_attendance
       FROM attendance_records ar
       JOIN attendance_sessions s ON s.id = ar.${columns.sessionIdFk}
       WHERE ${where.sql} AND ${attendedCase} = 1
       GROUP BY s.id, s.session_date, s.${columns.sessionType}
       ORDER BY total_attendance DESC, s.session_date DESC
       LIMIT 1`
        .replaceAll('ar.effective_attendance_type', effectiveAttendanceExpression),
      where.params
    ),
    db.query(
      `SELECT
         s.id,
         s.session_date,
         s.${columns.sessionType} AS session_type,
         s.status
       FROM attendance_sessions s
       WHERE ${where.sql}
       ORDER BY s.session_date DESC, s.id DESC
       LIMIT 100`,
      where.params
    ),
    db.query(
      `SELECT
         COUNT(*) AS total_attendance,
         COUNT(DISTINCT COALESCE(mp.user_id, ar.member_id)) AS unique_attendees,
         SUM(CASE WHEN ${onTimeCase} = 1 THEN 1 ELSE 0 END) AS on_time_count,
         SUM(CASE WHEN ${onTimeCase} = 0 THEN 1 ELSE 0 END) AS late_count
       FROM attendance_records ar
       JOIN attendance_sessions s ON s.id = ar.${columns.sessionIdFk}
       LEFT JOIN member_profiles mp ON mp.id = ar.member_id
       WHERE ${comparisonWhere.sql} AND ${attendedCase} = 1`
        .replaceAll('ar.effective_attendance_type', effectiveAttendanceExpression),
      comparisonWhere.params
    ),
    db.query(
      `SELECT COUNT(*) AS total_sessions
       FROM attendance_sessions s
       WHERE ${comparisonWhere.sql}`,
      comparisonWhere.params
    ),
  ]);

  const summaryRow = summaryRows[0][0] || {};
  const currentSessionCount = Number(sessionCountRows[0][0]?.total_sessions || 0);
  const previousSummaryRow = comparisonSummaryRows[0][0] || {};
  const previousSessionCount = Number(comparisonSessionCountRows[0][0]?.total_sessions || 0);

  const totalAttendance = Number(summaryRow.total_attendance || 0);
  const uniqueAttendees = Number(summaryRow.unique_attendees || 0);
  const onTimeCount = Number(summaryRow.on_time_count || 0);
  const lateCount = Number(summaryRow.late_count || 0);
  const onTimeDenominator = onTimeCount + lateCount;
  const averageAttendancePerSession = currentSessionCount > 0 ? totalAttendance / currentSessionCount : 0;
  const onTimeRate = onTimeDenominator > 0 ? (onTimeCount / onTimeDenominator) * 100 : 0;
  const averageArrivalTime = formatTimeFromSeconds(Number(summaryRow.average_arrival_seconds));

  const previousTotalAttendance = Number(previousSummaryRow.total_attendance || 0);
  const previousUniqueAttendees = Number(previousSummaryRow.unique_attendees || 0);
  const previousOnTimeCount = Number(previousSummaryRow.on_time_count || 0);
  const previousLateCount = Number(previousSummaryRow.late_count || 0);
  const previousOnTimeDenominator = previousOnTimeCount + previousLateCount;
  const previousAverageAttendancePerSession = previousSessionCount > 0 ? previousTotalAttendance / previousSessionCount : 0;
  const previousOnTimeRate = previousOnTimeDenominator > 0 ? (previousOnTimeCount / previousOnTimeDenominator) * 100 : 0;

  const trend = (trendRows[0] || []).map((row) => ({
    period_start: normalizeDateOnly(row.period_start),
    label: formatTrendLabel(filters.groupBy, row.period_start),
    total_attendance: Number(row.total_attendance || 0),
    unique_attendees: Number(row.unique_attendees || 0),
  }));

  const arrivalDistribution = (arrivalDistributionRows[0] || []).map((row) => ({
    bucket_index: Number(row.bucket_index || 0),
    label: getBucketLabel(Number(row.bucket_index || 0)),
    total_attendance: Number(row.total_attendance || 0),
  }));

  const topMembers = (topMembersRows[0] || []).map((row) => ({
    full_name: row.full_name,
    email: row.email,
    total_attendance: Number(row.total_attendance || 0),
    current_streak: Number(row.current_streak || 0),
    longest_streak: Number(row.longest_streak || 0),
    average_arrival_time: formatTimeFromSeconds(Number(row.average_arrival_seconds)),
  }));

  const peakSession = peakSessionRows[0][0]
    ? {
        id: Number(peakSessionRows[0][0].id),
        session_date: normalizeDateOnly(peakSessionRows[0][0].session_date),
        session_type: peakSessionRows[0][0].session_type,
        session_label: peakSessionRows[0][0].session_label,
        total_attendance: Number(peakSessionRows[0][0].total_attendance || 0),
      }
    : null;

  const topBucket = arrivalDistribution.reduce((best, current) => {
    if (!best || current.total_attendance > best.total_attendance) {
      return { ...current, count: current.total_attendance };
    }
    return best;
  }, null);

  const summary = {
    total_attendance: totalAttendance,
    unique_attendees: uniqueAttendees,
    total_sessions: currentSessionCount,
    average_attendance_per_session: roundNumber(averageAttendancePerSession, 1),
    on_time_count: onTimeCount,
    late_count: lateCount,
    on_time_rate: roundNumber(onTimeRate, 1),
    average_arrival_time: averageArrivalTime,
    comparison: filters.sessionId
      ? null
      : {
          total_attendance: getComparison(totalAttendance, previousTotalAttendance),
          unique_attendees: getComparison(uniqueAttendees, previousUniqueAttendees),
          average_attendance_per_session: getComparison(
            roundNumber(averageAttendancePerSession, 1),
            roundNumber(previousAverageAttendancePerSession, 1)
          ),
          on_time_rate: getComparison(roundNumber(onTimeRate, 1), roundNumber(previousOnTimeRate, 1), ' (rate)'),
        },
  };

  const onTimeBreakdown = [
    { key: 'on_time', label: 'Tepat waktu', value: onTimeCount },
    { key: 'late', label: 'Terlambat', value: lateCount },
  ];

  const insights = buildInsightItems({
    summary,
    topBucket,
    peakSession,
    topMember: topMembers[0] || null,
    filters,
  });

  return {
    filters: {
      start_date: filters.startDate,
      end_date: filters.endDate,
      session_id: filters.sessionId,
      group_by: filters.groupBy,
      previous_period: filters.sessionId
        ? null
        : {
            start_date: previousStartDate,
            end_date: previousEndDate,
          },
    },
    summary: {
      ...summary,
      average_arrival_time_label: formatTimeForDisplay(summary.average_arrival_time),
      on_time_rate_label: formatPercent(summary.on_time_rate),
    },
    trend,
    arrival_distribution: arrivalDistribution,
    on_time_breakdown: onTimeBreakdown,
    top_members: topMembers.map((member) => ({
      ...member,
      average_arrival_time_label: formatTimeForDisplay(member.average_arrival_time),
    })),
    peak_session: peakSession,
    session_options: (sessionOptionsRows[0] || []).map((row) => ({
      id: Number(row.id),
      session_date: normalizeDateOnly(row.session_date),
      session_type: row.session_type,
      status: row.status,
      label: `${normalizeDateOnly(row.session_date)} - ${row.session_type}`,
    })),
    insights,
  };
};

module.exports = {
  getOverview,
};
