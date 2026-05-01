const pool = require('../config/database');
const { recordAdminAudit } = require('../services/adminAuditService');
const logger = require('../utils/logger');

const EXPORTS = {
  users: {
    filename: 'ptijs-users.csv',
    query: `SELECT id, email, username, full_name, phone, role, status, is_donor, created_at, last_login_at
            FROM users
            ORDER BY id DESC
            LIMIT ?`,
  },
  'attendance-sessions': {
    filename: 'ptijs-attendance-sessions.csv',
    query: `SELECT id, session_code, session_date, session_type, status, total_members_attended, cutoff_time, created_at
            FROM attendance_sessions
            ORDER BY session_date DESC, id DESC
            LIMIT ?`,
  },
  events: {
    filename: 'ptijs-events.csv',
    query: `SELECT id, title, date, start_time, end_time, location_name, category, status, sort_order, created_at
            FROM events
            ORDER BY date DESC, id DESC
            LIMIT ?`,
  },
  donations: {
    filename: 'ptijs-donations.csv',
    query: `SELECT id, user_id, amount, donation_date, notes, created_at
            FROM donations
            ORDER BY donation_date DESC, id DESC
            LIMIT ?`,
  },
};

const escapeCsvValue = (value) => {
  if (value === null || typeof value === 'undefined') {
    return '';
  }

  const stringValue = String(value);
  if (/[",\n\r]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
};

const toCsv = (rows) => {
  if (!rows.length) {
    return '';
  }

  const headers = Object.keys(rows[0]);
  return [
    headers.map(escapeCsvValue).join(','),
    ...rows.map((row) => headers.map((header) => escapeCsvValue(row[header])).join(',')),
  ].join('\n');
};

const parseLimit = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return 5000;
  }

  return Math.min(Math.max(Math.trunc(parsed), 1), 10000);
};

const exportOperationalCsv = async (req, res) => {
  const resource = req.params?.resource;
  const config = EXPORTS[resource];

  if (!config) {
    return res.status(404).json({ success: false, message: 'Jenis export tidak ditemukan.' });
  }

  try {
    const limit = parseLimit(req.query?.limit);
    const [rows] = await pool.query(config.query, [limit]);
    const csv = toCsv(rows);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = config.filename.replace('.csv', `-${timestamp}.csv`);

    await recordAdminAudit(req, {
      action: 'operational_export.csv',
      entity_type: resource,
      metadata: {
        row_count: rows.length,
        limit,
      },
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(csv);
  } catch (error) {
    logger.error('Export operational CSV error', error, { admin_id: req.user?.id, resource });
    return res.status(500).json({ success: false, message: 'Gagal export CSV operasional.' });
  }
};

module.exports = {
  exportOperationalCsv,
};
