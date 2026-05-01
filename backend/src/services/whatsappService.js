const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const db = require('../config/database');
const { env } = require('../config/env');
const logger = require('../utils/logger');

let client = null;
let queueTimer = null;
let queueRunning = false;
let qrDataUrl = null;
let lastError = null;
let runtimeStatus = env.whatsappEnabled ? 'starting' : 'disabled';

const TABLES_SQL = [
  `CREATE TABLE IF NOT EXISTS whatsapp_broadcasts (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    title VARCHAR(160) NOT NULL,
    audience VARCHAR(60) NOT NULL,
    message TEXT NOT NULL,
    status ENUM('draft', 'queued', 'processing', 'completed', 'failed', 'cancelled') NOT NULL DEFAULT 'queued',
    total_count INT NOT NULL DEFAULT 0,
    queued_count INT NOT NULL DEFAULT 0,
    sent_count INT NOT NULL DEFAULT 0,
    failed_count INT NOT NULL DEFAULT 0,
    skipped_count INT NOT NULL DEFAULT 0,
    created_by BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_whatsapp_broadcasts_status (status),
    KEY idx_whatsapp_broadcasts_created_by (created_by)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS whatsapp_messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    broadcast_id BIGINT UNSIGNED NULL,
    target_user_id BIGINT UNSIGNED NULL,
    target_name VARCHAR(160) NULL,
    target_phone VARCHAR(40) NOT NULL,
    normalized_phone VARCHAR(40) NULL,
    message TEXT NOT NULL,
    status ENUM('queued', 'sending', 'sent', 'failed', 'skipped') NOT NULL DEFAULT 'queued',
    provider VARCHAR(40) NOT NULL DEFAULT 'whatsapp-web.js',
    attempt_count INT NOT NULL DEFAULT 0,
    last_error VARCHAR(255) NULL,
    sent_at DATETIME NULL,
    created_by BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_whatsapp_messages_status_created (status, created_at),
    KEY idx_whatsapp_messages_broadcast (broadcast_id),
    KEY idx_whatsapp_messages_target_user (target_user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const ensureWhatsappTables = async () => {
  for (const sql of TABLES_SQL) {
    await db.query(sql);
  }
};

const removeStaleChromiumLocks = (basePath) => {
  const sessionPath = path.join(basePath, 'session');
  const lockFileNames = ['SingletonCookie', 'SingletonLock', 'SingletonSocket'];

  for (const fileName of lockFileNames) {
    const targetPath = path.join(sessionPath, fileName);
    try {
      fs.lstatSync(targetPath);
      fs.rmSync(targetPath, { force: true });
    } catch (error) {
      if (error.code !== 'ENOENT') {
        logger.warn('Failed to remove stale Chromium lock', { path: targetPath, error: error.message });
      }
    }
  }
};

const normalizeWhatsappPhone = (phone) => {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) {
    return null;
  }

  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }

  if (digits.startsWith('8')) {
    return `62${digits}`;
  }

  return digits;
};

const normalizeSelectedUserIds = (selectedUserIds = []) => {
  if (!Array.isArray(selectedUserIds)) {
    return [];
  }

  return [...new Set(
    selectedUserIds
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0)
  )].slice(0, 100);
};

const resolveAudience = async (audience, customPhone = '', selectedUserIds = []) => {
  if (audience === 'custom') {
    return [{
      id: null,
      full_name: 'Custom',
      phone: customPhone,
    }];
  }

  if (audience === 'selected_users') {
    const ids = normalizeSelectedUserIds(selectedUserIds);
    if (ids.length === 0) {
      const error = new Error('Pilih minimal satu penerima WhatsApp.');
      error.statusCode = 400;
      throw error;
    }

    const [rows] = await db.query(
      `SELECT id, full_name, phone
       FROM users
       WHERE id IN (${ids.map(() => '?').join(',')})
         AND status = 'active'
         AND phone IS NOT NULL
         AND phone <> ''
       ORDER BY full_name ASC, id ASC`,
      ids
    );

    return rows;
  }

  const whereByAudience = {
    all_active: "status = 'active'",
    members: "status = 'active' AND role = 'member'",
    donors: "status = 'active' AND is_donor = 1",
    admins: "status = 'active' AND role = 'admin'",
  };

  const whereClause = whereByAudience[audience];
  if (!whereClause) {
    const error = new Error('Audience WhatsApp tidak valid.');
    error.statusCode = 400;
    throw error;
  }

  const [rows] = await db.query(
    `SELECT id, full_name, phone
     FROM users
     WHERE ${whereClause}
       AND phone IS NOT NULL
       AND phone <> ''
     ORDER BY id ASC`
  );

  return rows;
};

const getRecipientCandidates = async ({ search = '', limit = 120 } = {}) => {
  const safeLimit = Math.max(20, Math.min(Number(limit) || 120, 200));
  const keyword = String(search || '').trim();
  const params = [];
  let searchClause = '';

  if (keyword) {
    searchClause = 'AND (full_name LIKE ? OR email LIKE ? OR phone LIKE ?)';
    const like = `%${keyword}%`;
    params.push(like, like, like);
  }

  params.push(safeLimit);
  const [rows] = await db.query(
    `SELECT id, full_name, email, phone, role, is_donor
     FROM users
     WHERE status = 'active'
       AND phone IS NOT NULL
       AND phone <> ''
       ${searchClause}
     ORDER BY full_name ASC, id ASC
     LIMIT ?`,
    params
  );

  return rows;
};

const syncBroadcastCounts = async (broadcastId) => {
  if (!broadcastId) {
    return;
  }

  await db.query(
    `UPDATE whatsapp_broadcasts b
     LEFT JOIN (
       SELECT
         broadcast_id,
         COUNT(*) AS total_count,
         SUM(status = 'queued') AS queued_count,
         SUM(status = 'sent') AS sent_count,
         SUM(status = 'failed') AS failed_count,
         SUM(status = 'skipped') AS skipped_count
       FROM whatsapp_messages
       WHERE broadcast_id = ?
       GROUP BY broadcast_id
     ) m ON m.broadcast_id = b.id
     SET
       b.total_count = COALESCE(m.total_count, 0),
       b.queued_count = COALESCE(m.queued_count, 0),
       b.sent_count = COALESCE(m.sent_count, 0),
       b.failed_count = COALESCE(m.failed_count, 0),
       b.skipped_count = COALESCE(m.skipped_count, 0),
       b.status = CASE
         WHEN COALESCE(m.queued_count, 0) > 0 THEN 'queued'
         WHEN COALESCE(m.failed_count, 0) > 0 THEN 'failed'
         ELSE 'completed'
       END
     WHERE b.id = ?`,
    [broadcastId, broadcastId]
  );
};

const enqueueBroadcast = async ({ title, audience, message, customPhone = '', selectedUserIds = [], createdBy }) => {
  await ensureWhatsappTables();

  const cleanMessage = String(message || '').trim();
  if (!cleanMessage || cleanMessage.length > 3000) {
    const error = new Error('Pesan WhatsApp wajib diisi dan maksimal 3000 karakter.');
    error.statusCode = 400;
    throw error;
  }

  const targets = await resolveAudience(audience, customPhone, selectedUserIds);
  if (targets.length === 0) {
    const error = new Error('Tidak ada penerima WhatsApp valid untuk audience ini.');
    error.statusCode = 400;
    throw error;
  }
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const [broadcastResult] = await connection.query(
      `INSERT INTO whatsapp_broadcasts (title, audience, message, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, 'queued', ?, NOW(), NOW())`,
      [String(title || 'Broadcast WhatsApp').trim().slice(0, 160), audience, cleanMessage, createdBy || null]
    );

    const broadcastId = broadcastResult.insertId;
    let queued = 0;
    let skipped = 0;

    for (const target of targets) {
      const normalized = normalizeWhatsappPhone(target.phone);
      const status = normalized ? 'queued' : 'skipped';
      if (status === 'queued') queued += 1;
      if (status === 'skipped') skipped += 1;

      await connection.query(
        `INSERT INTO whatsapp_messages (
           broadcast_id, target_user_id, target_name, target_phone, normalized_phone,
           message, status, last_error, created_by, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          broadcastId,
          target.id || null,
          target.full_name || null,
          target.phone || '',
          normalized,
          cleanMessage,
          status,
          normalized ? null : 'Nomor WhatsApp kosong/tidak valid.',
          createdBy || null,
        ]
      );
    }

    await connection.query(
      `UPDATE whatsapp_broadcasts
       SET total_count = ?, queued_count = ?, skipped_count = ?, status = ?
       WHERE id = ?`,
      [targets.length, queued, skipped, queued > 0 ? 'queued' : 'completed', broadcastId]
    );

    await connection.commit();
    return { id: broadcastId, total_count: targets.length, queued_count: queued, skipped_count: skipped };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

const enqueueDirectMessage = async ({ targetUserId = null, targetName = '', targetPhone = '', message = '', createdBy = null }) => {
  await ensureWhatsappTables();

  const cleanMessage = String(message || '').trim();
  if (!cleanMessage || cleanMessage.length > 3000) {
    const error = new Error('Pesan WhatsApp wajib diisi dan maksimal 3000 karakter.');
    error.statusCode = 400;
    throw error;
  }

  const normalized = normalizeWhatsappPhone(targetPhone);
  await db.query(
    `INSERT INTO whatsapp_messages (
       broadcast_id, target_user_id, target_name, target_phone, normalized_phone,
       message, status, last_error, created_by, created_at, updated_at
     ) VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
    [
      targetUserId || null,
      targetName || null,
      targetPhone || '',
      normalized,
      cleanMessage,
      normalized ? 'queued' : 'skipped',
      normalized ? null : 'Nomor WhatsApp kosong/tidak valid.',
      createdBy || null,
    ]
  );
};

const sendQueuedMessage = async (row) => {
  if (!client || runtimeStatus !== 'ready') {
    throw new Error('WhatsApp belum ready. Scan QR dan pastikan session aktif.');
  }

  const chatId = `${row.normalized_phone}@c.us`;
  await client.sendMessage(chatId, row.message);
};

const processQueue = async () => {
  await ensureWhatsappTables();

  if (queueRunning) {
    return { processed: 0, skipped: true };
  }

  if (!env.whatsappEnabled || runtimeStatus !== 'ready') {
    return { processed: 0, skipped: true, reason: runtimeStatus };
  }

  queueRunning = true;
  let processed = 0;
  const limit = Math.max(1, Math.min(Number(env.whatsappMaxPerCycle || 3), 20));

  try {
    const [rows] = await db.query(
      `SELECT *
       FROM whatsapp_messages
       WHERE status = 'queued'
       ORDER BY created_at ASC, id ASC
       LIMIT ?`,
      [limit]
    );

    for (const row of rows) {
      await db.query(
        `UPDATE whatsapp_messages
         SET status = 'sending', attempt_count = attempt_count + 1, updated_at = NOW()
         WHERE id = ? AND status = 'queued'`,
        [row.id]
      );

      try {
        await sendQueuedMessage(row);
        await db.query(
          `UPDATE whatsapp_messages
           SET status = 'sent', sent_at = NOW(), last_error = NULL, updated_at = NOW()
           WHERE id = ?`,
          [row.id]
        );
      } catch (error) {
        await db.query(
          `UPDATE whatsapp_messages
           SET status = ?, last_error = ?, updated_at = NOW()
           WHERE id = ?`,
          [row.attempt_count >= 2 ? 'failed' : 'queued', String(error.message || error).slice(0, 255), row.id]
        );
      }

      await syncBroadcastCounts(row.broadcast_id);
      processed += 1;
    }

    return { processed };
  } finally {
    queueRunning = false;
  }
};

const getStatus = () => ({
  enabled: env.whatsappEnabled,
  queue_enabled: env.whatsappQueueEnabled,
  status: runtimeStatus,
  ready: runtimeStatus === 'ready',
  has_qr: Boolean(qrDataUrl),
  qr_data_url: qrDataUrl,
  last_error: lastError,
});

const getRecentBroadcasts = async () => {
  await ensureWhatsappTables();
  const [broadcasts] = await db.query(
    `SELECT b.*, u.full_name AS created_by_name
     FROM whatsapp_broadcasts b
     LEFT JOIN users u ON u.id = b.created_by
     ORDER BY b.created_at DESC
     LIMIT 30`
  );
  return broadcasts;
};

const getRecentMessages = async (broadcastId = null) => {
  await ensureWhatsappTables();
  const params = [];
  const where = broadcastId ? 'WHERE wm.broadcast_id = ?' : '';
  if (broadcastId) params.push(broadcastId);

  const [messages] = await db.query(
    `SELECT wm.*, u.full_name AS target_user_name
     FROM whatsapp_messages wm
     LEFT JOIN users u ON u.id = wm.target_user_id
     ${where}
     ORDER BY wm.created_at DESC
     LIMIT 80`,
    params
  );
  return messages;
};

const startQueueScheduler = () => {
  if (!env.whatsappQueueEnabled || queueTimer) {
    return;
  }

  queueTimer = setInterval(() => {
    void processQueue().catch((error) => logger.error('WhatsApp queue processor failed', error));
  }, env.whatsappQueueIntervalMs);
};

const startWhatsAppService = async () => {
  if (!env.whatsappEnabled) {
    runtimeStatus = 'disabled';
    return;
  }

  await ensureWhatsappTables();
  startQueueScheduler();

  let wwebjs;
  try {
    wwebjs = require('whatsapp-web.js');
  } catch (error) {
    runtimeStatus = 'missing_dependency';
    lastError = 'whatsapp-web.js belum terinstall.';
    logger.error('WhatsApp dependency missing', error);
    return;
  }

  const { Client, LocalAuth } = wwebjs;
  fs.mkdirSync(env.whatsappSessionPath, { recursive: true });
  removeStaleChromiumLocks(env.whatsappSessionPath);

  client = new Client({
    authStrategy: new LocalAuth({
      dataPath: env.whatsappSessionPath,
    }),
    puppeteer: {
      headless: true,
      executablePath: env.whatsappPuppeteerExecutablePath || undefined,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    },
  });

  client.on('qr', async (qr) => {
    runtimeStatus = 'qr';
    qrDataUrl = await QRCode.toDataURL(qr);
    lastError = null;
    logger.info('WhatsApp QR generated; scan from admin panel');
  });

  client.on('ready', () => {
    runtimeStatus = 'ready';
    qrDataUrl = null;
    lastError = null;
    logger.info('WhatsApp client ready');
  });

  client.on('authenticated', () => {
    runtimeStatus = 'authenticated';
    qrDataUrl = null;
    logger.info('WhatsApp client authenticated');
  });

  client.on('disconnected', (reason) => {
    runtimeStatus = 'disconnected';
    lastError = String(reason || 'Disconnected');
    logger.warn('WhatsApp client disconnected', { reason });
  });

  client.on('auth_failure', (message) => {
    runtimeStatus = 'auth_failure';
    lastError = String(message || 'Authentication failed');
    logger.error('WhatsApp auth failure', { message });
  });

  runtimeStatus = 'initializing';
  client.initialize().catch((error) => {
    runtimeStatus = 'error';
    lastError = error.message;
    logger.error('WhatsApp client initialize failed', error);
  });
};

const stopWhatsAppService = async () => {
  if (queueTimer) {
    clearInterval(queueTimer);
    queueTimer = null;
  }

  if (client) {
    await client.destroy().catch((error) => logger.warn('WhatsApp destroy failed', { error: error.message }));
    client = null;
  }
};

module.exports = {
  ensureWhatsappTables,
  enqueueBroadcast,
  enqueueDirectMessage,
  getRecentBroadcasts,
  getRecentMessages,
  getRecipientCandidates,
  getStatus,
  normalizeWhatsappPhone,
  processQueue,
  startWhatsAppService,
  stopWhatsAppService,
};
