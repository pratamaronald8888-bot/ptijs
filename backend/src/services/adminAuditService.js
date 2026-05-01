const pool = require('../config/database');
const { env } = require('../config/env');
const { appendEntry, readRecentEntriesSync } = require('./systemLogService');

const SENSITIVE_KEY_PATTERN = /(password|passphrase|token|secret|authorization|cookie|credential|otp|pin)/i;
const MAX_METADATA_DEPTH = 4;
const MAX_STRING_LENGTH = 500;
let tableEnsurePromise = null;

const clampNumber = (value, fallback, min, max) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(Math.max(Math.trunc(parsed), min), max);
};

const sanitizeValue = (value, depth = 0) => {
  if (depth > MAX_METADATA_DEPTH) {
    return '[truncated]';
  }

  if (value === null || typeof value === 'undefined') {
    return value;
  }

  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH ? `${value.slice(0, MAX_STRING_LENGTH)}...` : value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeValue(item, depth + 1));
  }

  if (typeof value === 'object') {
    return Object.entries(value).reduce((acc, [key, item]) => {
      acc[key] = SENSITIVE_KEY_PATTERN.test(key) ? '[redacted]' : sanitizeValue(item, depth + 1);
      return acc;
    }, {});
  }

  return String(value);
};

const getRequestIp = (req) => {
  const forwardedFor = req.headers?.['x-forwarded-for'];
  if (Array.isArray(forwardedFor)) {
    return forwardedFor[0] || req.ip || null;
  }

  return forwardedFor?.split(',')?.[0]?.trim() || req.ip || null;
};

const isDatabaseAuditEnabled = () => env.nodeEnv !== 'test';

const ensureAdminAuditTable = async () => {
  if (!isDatabaseAuditEnabled()) {
    return false;
  }

  if (!tableEnsurePromise) {
    tableEnsurePromise = pool.query(`
      CREATE TABLE IF NOT EXISTS admin_audit_logs (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        action VARCHAR(120) NOT NULL,
        entity_type VARCHAR(80) NULL,
        entity_id VARCHAR(120) NULL,
        status ENUM('success', 'failure', 'denied') NOT NULL DEFAULT 'success',
        actor_user_id BIGINT UNSIGNED NULL,
        actor_email VARCHAR(255) NULL,
        actor_role VARCHAR(40) NULL,
        request_id VARCHAR(80) NULL,
        ip_address VARCHAR(80) NULL,
        user_agent VARCHAR(255) NULL,
        metadata JSON NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_admin_audit_created_at (created_at),
        KEY idx_admin_audit_actor (actor_user_id),
        KEY idx_admin_audit_action (action),
        KEY idx_admin_audit_entity (entity_type, entity_id),
        CONSTRAINT fk_admin_audit_actor
          FOREIGN KEY (actor_user_id) REFERENCES users (id)
          ON DELETE SET NULL
          ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `).then(() => true).catch(() => {
      tableEnsurePromise = null;
      return false;
    });
  }

  return tableEnsurePromise;
};

const recordAdminAudit = (req, details = {}) => {
  const {
    action,
    entity_type = null,
    entity_id = null,
    status = 'success',
    metadata = {},
  } = details;

  if (!action) {
    return Promise.resolve();
  }

  const entry = {
    type: 'admin_audit',
    action,
    entity_type,
    entity_id: entity_id === null || typeof entity_id === 'undefined' ? null : String(entity_id),
    status,
    actor_user_id: req.user?.id ?? null,
    actor_email: req.user?.email ?? null,
    actor_role: req.user?.role ?? null,
    request_id: req.requestId ?? null,
    ip: getRequestIp(req),
    user_agent: req.headers?.['user-agent'] || null,
    metadata: sanitizeValue(metadata),
  };

  return appendEntry(entry)
    .then(async () => {
      const canWriteDatabase = await ensureAdminAuditTable();
      if (!canWriteDatabase) {
        return;
      }

      await pool.query(
        `INSERT INTO admin_audit_logs (
          action, entity_type, entity_id, status, actor_user_id, actor_email, actor_role,
          request_id, ip_address, user_agent, metadata, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          entry.action,
          entry.entity_type,
          entry.entity_id,
          entry.status,
          entry.actor_user_id,
          entry.actor_email,
          entry.actor_role,
          entry.request_id,
          entry.ip,
          entry.user_agent ? String(entry.user_agent).slice(0, 255) : null,
          JSON.stringify(entry.metadata || {}),
        ]
      );
    })
    .catch(() => {});
};

const getRecentAdminAuditEntries = async ({ days = 14, limit = 100, action = '', status = '', actor = '' } = {}) => {
  const safeDays = clampNumber(days, 14, 1, 30);
  const safeLimit = clampNumber(limit, 100, 1, 250);
  const normalizedAction = typeof action === 'string' ? action.trim() : '';
  const normalizedStatus = ['success', 'failure', 'denied'].includes(status) ? status : '';
  const normalizedActor = typeof actor === 'string' ? actor.trim() : '';

  const canReadDatabase = await ensureAdminAuditTable();
  if (canReadDatabase) {
    const where = ['created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)'];
    const params = [safeDays];

    if (normalizedAction) {
      where.push('action LIKE ?');
      params.push(`%${normalizedAction}%`);
    }

    if (normalizedStatus) {
      where.push('status = ?');
      params.push(normalizedStatus);
    }

    if (normalizedActor) {
      where.push('(actor_email LIKE ? OR actor_role LIKE ?)');
      params.push(`%${normalizedActor}%`, `%${normalizedActor}%`);
    }

    params.push(safeLimit);
    const [rows] = await pool.query(
      `SELECT id, action, entity_type, entity_id, status, actor_user_id, actor_email,
              actor_role, request_id, ip_address, user_agent, metadata, created_at
       FROM admin_audit_logs
       WHERE ${where.join(' AND ')}
       ORDER BY created_at DESC
       LIMIT ?`,
      params
    );

    return rows.map((row) => ({
      ...row,
      timestamp: row.created_at,
      ip: row.ip_address,
      metadata: typeof row.metadata === 'string' ? (() => {
        try {
          return JSON.parse(row.metadata || '{}');
        } catch {
          return {};
        }
      })() : row.metadata,
    }));
  }

  return readRecentEntriesSync({ days: safeDays, limit: 5000 })
    .filter((entry) => entry?.type === 'admin_audit')
    .filter((entry) => (normalizedAction ? String(entry.action || '').includes(normalizedAction) : true))
    .filter((entry) => (normalizedStatus ? entry.status === normalizedStatus : true))
    .filter((entry) => (normalizedActor ? String(entry.actor_email || entry.actor_role || '').includes(normalizedActor) : true))
    .slice(-safeLimit)
    .reverse();
};

const adminAuditRequestMiddleware = (req, res, next) => {
  const method = String(req.method || '').toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return next();
  }

  res.on('finish', () => {
    if (req.user?.role !== 'admin') {
      return;
    }

    if (req.originalUrl?.includes('/api/admin/audit-log')) {
      return;
    }

    const statusCode = Number(res.statusCode || 0);
    recordAdminAudit(req, {
      action: `http.${method.toLowerCase()}`,
      entity_type: 'api_request',
      status: statusCode >= 200 && statusCode < 400 ? 'success' : statusCode === 403 ? 'denied' : 'failure',
      metadata: {
        path: req.originalUrl,
        status_code: statusCode,
      },
    });
  });

  return next();
};

module.exports = {
  adminAuditRequestMiddleware,
  ensureAdminAuditTable,
  getRecentAdminAuditEntries,
  recordAdminAudit,
};
