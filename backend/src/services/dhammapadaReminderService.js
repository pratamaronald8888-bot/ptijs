const cron = require('node-cron');
const db = require('../config/database');
const { env } = require('../config/env');
const logger = require('../utils/logger');

let reminderTask = null;
let reminderStarted = false;
let missingLogTableWarningShown = false;
const REMINDER_CRON_EXPRESSION =
  process.env.DHAMMAPADA_REMINDER_CRON?.trim() || (env.nodeEnv === 'development' ? '*/1 * * * *' : '0 20 * * *');

const insertReminderLog = async (postId, status) => {
  try {
    await db.query(
      `INSERT INTO dhammapada_daily_log (
         date,
         post_id,
         status
       ) VALUES (CURDATE(), ?, ?)`,
      [postId || null, status]
    );
  } catch (error) {
    if (error?.code === 'ER_NO_SUCH_TABLE') {
      if (!missingLogTableWarningShown) {
        missingLogTableWarningShown = true;
        logger.warn('Dhammapada reminder log table not found; skipping log inserts until migration is applied');
      }
      return;
    }

    throw error;
  }
};

const runDhammapadaReminderCheck = async () => {
  logger.info('[REMINDER] Running Dhammapada daily check...');

  try {
    const [rows] = await db.query(
      `SELECT id, scheduled_for
       FROM dhammapada_posts
       WHERE DATE(scheduled_for) = CURDATE()
         AND status = 'scheduled'
       ORDER BY scheduled_for ASC
       LIMIT 1`
    );

    if (rows.length > 0) {
      const postId = Number(rows[0].id);
      logger.info(`[REMINDER] Dhammapada ready for today: ${postId}`, {
        post_id: postId,
        scheduled_for: rows[0].scheduled_for,
      });
      await insertReminderLog(postId, 'ready');
      return {
        status: 'ready',
        post_id: postId,
        scheduled_for: rows[0].scheduled_for,
      };
    }

    logger.info('[REMINDER] No scheduled Dhammapada today');
    await insertReminderLog(null, 'none');
    return {
      status: 'none',
      post_id: null,
      scheduled_for: null,
    };
  } catch (error) {
    logger.error('[REMINDER ERROR] Dhammapada reminder check failed', error);
    throw error;
  }
};

const startDhammapadaReminder = () => {
  if (reminderStarted) {
    return;
  }

  reminderTask = cron.schedule(
    REMINDER_CRON_EXPRESSION,
    async () => {
      try {
        await runDhammapadaReminderCheck();
      } catch (_error) {
        // Error is already logged in runDhammapadaReminderCheck.
      }
    },
    {
      scheduled: true,
      timezone: 'Asia/Bangkok',
    }
  );

  reminderStarted = true;
  logger.info('Dhammapada reminder scheduler started', {
    cron: REMINDER_CRON_EXPRESSION,
    timezone: 'Asia/Bangkok',
  });
};

const stopDhammapadaReminder = () => {
  reminderStarted = false;

  if (reminderTask) {
    reminderTask.stop();
    reminderTask.destroy();
    reminderTask = null;
  }
};

module.exports = {
  REMINDER_CRON_EXPRESSION,
  runDhammapadaReminderCheck,
  startDhammapadaReminder,
  stopDhammapadaReminder,
};
