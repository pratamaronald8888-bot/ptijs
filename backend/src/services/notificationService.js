const db = require('../config/database');
const { env } = require('../config/env');
const logger = require('../utils/logger');

let schedulerStarted = false;
let schedulerTimer = null;
let schedulerRunning = false;

const ensureNotificationsTable = async () => true;

const createUserNotification = async ({
  userId,
  type,
  title,
  message,
  occurrenceKey = null,
  metadata = null,
}, connection = db) => {
  await ensureNotificationsTable();

  const serializedMetadata =
    metadata && typeof metadata === 'object' ? JSON.stringify(metadata) : null;

  await connection.query(
    `INSERT INTO user_notifications (
       user_id, type, title, message, occurrence_key, metadata, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())
     ON DUPLICATE KEY UPDATE updated_at = NOW(), message = VALUES(message), metadata = VALUES(metadata)`,
    [userId, type, title, message, occurrenceKey, serializedMetadata]
  );
};

const notifyActiveAdmins = async ({
  type,
  title,
  message,
  metadata = null,
  occurrenceKeyPrefix = null,
}, connection = db) => {
  await ensureNotificationsTable();

  const [admins] = await connection.query(
    `SELECT id
     FROM users
     WHERE role = 'admin'
       AND status = 'active'`
  );

  let insertedCount = 0;

  for (const admin of admins) {
    const adminId = Number(admin.id || 0);
    if (!Number.isInteger(adminId) || adminId <= 0) {
      continue;
    }

    const occurrenceKey = occurrenceKeyPrefix ? `${occurrenceKeyPrefix}:admin:${adminId}` : null;
    await createUserNotification(
      {
        userId: adminId,
        type,
        title,
        message,
        occurrenceKey,
        metadata,
      },
      connection
    );
    insertedCount += 1;
  }

  return insertedCount;
};

const getDueReminderRows = async (now = new Date()) => {
  let rows = [];
  try {
    const [result] = await db.query(
      `SELECT
         rs.user_id,
         rs.reminder_type,
         rs.day_of_month,
         rs.month_of_year,
         rs.reminder_time,
         u.full_name,
         u.phone
       FROM donor_reminder_settings rs
       JOIN users u ON u.id = rs.user_id
       WHERE
         rs.reminder_enabled = 1
         AND u.is_donor = 1
         AND u.status = 'active'`
    );
    rows = result;
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE') {
      return [];
    }
    throw error;
  }

  const currentHours = now.getHours();
  const currentMinutes = now.getMinutes();
  const currentDate = now.getDate();
  const currentMonth = now.getMonth() + 1;

  return rows.filter((row) => {
    const reminderType = row.reminder_type === 'yearly' ? 'yearly' : 'monthly';
    const reminderDay = Number(row.day_of_month || 0);
    const reminderMonth = Number(row.month_of_year || 0);

    if (!reminderDay || reminderDay < 1 || reminderDay > 31) {
      return false;
    }

    if (reminderType === 'monthly' && currentDate !== reminderDay) {
      return false;
    }

    if (reminderType === 'yearly' && (currentDate !== reminderDay || currentMonth !== reminderMonth)) {
      return false;
    }

    if (row.reminder_time) {
      const [hours, minutes] = String(row.reminder_time).split(':').map((value) => Number.parseInt(value, 10));
      if (Number.isNaN(hours) || Number.isNaN(minutes)) {
        return false;
      }
      if (currentHours < hours || (currentHours === hours && currentMinutes < minutes)) {
        return false;
      }
    }

    return true;
  });
};

const generateDueDonorReminderNotifications = async (now = new Date()) => {
  await ensureNotificationsTable();

  const dueRows = await getDueReminderRows(now);
  if (dueRows.length === 0) {
    return 0;
  }

  const isoDate = now.toISOString().slice(0, 10);
  let insertedCount = 0;

  for (const row of dueRows) {
    const reminderType = row.reminder_type === 'yearly' ? 'yearly' : 'monthly';
    const occurrenceKey = `donor-reminder:${reminderType}:${isoDate}`;
    const title = reminderType === 'yearly' ? 'Reminder Donasi Tahunan' : 'Reminder Donasi Bulanan';
    const message =
      reminderType === 'yearly'
        ? `Halo ${row.full_name || 'Donatur'}, ini pengingat donasi tahunan kamu.`
        : `Halo ${row.full_name || 'Donatur'}, ini pengingat donasi bulanan kamu.`;

    const [result] = await db.query(
      `INSERT INTO user_notifications (
         user_id, type, title, message, occurrence_key, metadata, created_at, updated_at
       ) VALUES (?, 'donor_reminder', ?, ?, ?, ?, NOW(), NOW())
       ON DUPLICATE KEY UPDATE updated_at = updated_at`,
      [
        row.user_id,
        title,
        message,
        occurrenceKey,
        JSON.stringify({
          reminder_type: reminderType,
          reminder_day: row.day_of_month,
          reminder_month: row.month_of_year,
        }),
      ]
    );

    if (result.affectedRows === 1) {
      insertedCount += 1;

      if (env.whatsappEnabled && env.whatsappQueueEnabled) {
        try {
          const whatsappService = require('./whatsappService');
          await whatsappService.enqueueDirectMessage({
            targetUserId: row.user_id,
            targetName: row.full_name || 'Donatur',
            targetPhone: row.phone || '',
            message,
          });
        } catch (error) {
          logger.error('Failed to enqueue WhatsApp donor reminder', error, { user_id: row.user_id });
        }
      }
    }
  }

  return insertedCount;
};

const startNotificationScheduler = () => {
  if (schedulerStarted) {
    return;
  }

  if (!env.notificationSchedulerEnabled) {
    logger.info('Notification scheduler disabled by configuration');
    return;
  }

  if (!env.notificationSchedulerLeader) {
    logger.warn('Notification scheduler skipped on this instance; enable only one leader instance in multi-instance deployments');
    return;
  }

  schedulerStarted = true;

  const runCycle = async () => {
    if (schedulerRunning) {
      logger.warn('Notification scheduler cycle skipped because the previous cycle is still running');
      return;
    }

    schedulerRunning = true;
    try {
      await generateDueDonorReminderNotifications(new Date());
    } catch (error) {
      logger.error('Notification scheduler error', error);
    } finally {
      schedulerRunning = false;
    }
  };

  const scheduleNext = () => {
    schedulerTimer = setTimeout(async () => {
      await runCycle();
      if (schedulerStarted) {
        scheduleNext();
      }
    }, env.notificationSchedulerIntervalMs);
  };

  void runCycle().finally(() => {
    if (schedulerStarted) {
      scheduleNext();
    }
  });
};

const stopNotificationScheduler = () => {
  schedulerStarted = false;
  schedulerRunning = false;

  if (schedulerTimer) {
    clearTimeout(schedulerTimer);
    schedulerTimer = null;
  }
};

module.exports = {
  ensureNotificationsTable,
  createUserNotification,
  notifyActiveAdmins,
  generateDueDonorReminderNotifications,
  startNotificationScheduler,
  stopNotificationScheduler,
  getSchedulerTimer: () => schedulerTimer,
};
