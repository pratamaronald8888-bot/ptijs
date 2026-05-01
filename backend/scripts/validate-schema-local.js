const mysql = require('mysql2/promise');
const { env } = require('../src/config/env');

const ALLOWED_LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const ALLOWED_LOCAL_PORTS = new Set([3306, 3307]);

const REQUIRED_SCHEMA = {
  users: ['id', 'email', 'username', 'password', 'full_name', 'phone', 'role', 'status', 'is_donor', 'last_login_at'],
  member_profiles: ['id', 'user_id', 'member_code', 'full_name', 'phone', 'date_of_birth', 'photo_url', 'status', 'join_date', 'sadhu_level'],
  attendance_sessions: ['id', 'session_code', 'session_date', 'session_type', 'status', 'cutoff_time', 'qr_expires_at', 'created_by', 'closed_by'],
  attendance_records: ['id', 'session_id', 'member_id', 'attendance_type', 'check_in_method', 'recorded_by', 'admin_override_type', 'recorded_at'],
  sadhu_streaks: ['id', 'member_id', 'current_streak', 'longest_streak', 'last_attendance_date', 'life_points_balance'],
  service_points: ['id', 'member_id', 'total_earned', 'total_spent', 'balance', 'last_activity_date'],
  service_point_records: ['id', 'member_id', 'type', 'points', 'reason', 'awarded_by', 'award_session_id'],
  service_point_requests: ['id', 'member_id', 'reward_name', 'requested_points', 'status', 'request_notes', 'admin_notes'],
  donations: ['id', 'user_id', 'amount', 'notes', 'donation_date'],
  donor_status_requests: ['id', 'user_id', 'request_type', 'status', 'requester_note', 'admin_note', 'resolved_by'],
  donor_donation_submissions: ['id', 'user_id', 'submission_thread_id', 'amount', 'payment_date', 'proof_image', 'status', 'linked_donation_id'],
  donor_reminder_settings: ['id', 'user_id', 'reminder_enabled', 'reminder_type', 'day_of_month', 'month_of_year', 'reminder_time'],
  donor_audit_logs: ['id', 'actor_user_id', 'target_user_id', 'entity_type', 'entity_id', 'action'],
  admin_audit_logs: ['id', 'action', 'entity_type', 'entity_id', 'status', 'actor_user_id', 'actor_email', 'request_id', 'metadata', 'created_at'],
  gallery: ['id', 'file_url', 'title', 'description', 'file_type', 'category', 'status', 'post_key', 'display_order', 'post_order', 'uploaded_by'],
  announcements: ['id', 'title', 'summary', 'content', 'cover_image', 'audience', 'status', 'is_pinned', 'published_at', 'expires_at'],
  events: ['id', 'title', 'description', 'date', 'start_time', 'end_time', 'location_name', 'category', 'status', 'sort_order'],
  event_registrations: ['id', 'event_id', 'member_id', 'registration_status'],
  event_reviews: ['id', 'event_id', 'user_id', 'attendance_id', 'rating', 'comment'],
  user_notifications: ['id', 'user_id', 'type', 'title', 'message', 'occurrence_key', 'metadata', 'read_at'],
  app_settings: ['id', 'setting_key', 'setting_value'],
  dhammapada_chapters: ['id', 'chapter_number', 'chapter_slug', 'chapter_title', 'chapter_url', 'source_name'],
  dhammapada_verses: ['id', 'chapter_id', 'verse_number', 'verse_label', 'verse_text', 'story_title', 'story_status', 'deleted_at'],
  dhammapada_posts: ['id', 'verse_id', 'title_override', 'caption', 'status', 'scheduled_for', 'published_at', 'created_by'],
  dhammapada_comments: ['id', 'post_id', 'user_id', 'content', 'status', 'moderated_by', 'moderated_at'],
  dhammapada_reflections: ['id', 'post_id', 'user_id', 'content', 'is_public', 'is_anonymous', 'status'],
  dhammapada_user_activity: ['id', 'user_id', 'post_id', 'activity_type', 'activity_date'],
  dhammapada_user_stats: ['user_id', 'current_reading_streak', 'longest_reading_streak', 'total_comments', 'total_reflections'],
  dhammapada_badges: ['id', 'code', 'name', 'description', 'icon', 'category'],
  dhammapada_user_badges: ['id', 'user_id', 'badge_id', 'awarded_at', 'context_value'],
  dhammapada_daily_log: ['id', 'date', 'post_id', 'status'],
  dhammapada_bookmarks: ['id', 'user_id', 'verse_id', 'created_at'],
  whatsapp_broadcasts: ['id', 'title', 'audience', 'message', 'status', 'total_count', 'queued_count', 'sent_count', 'failed_count', 'skipped_count', 'created_by'],
  whatsapp_messages: ['id', 'broadcast_id', 'target_user_id', 'target_phone', 'normalized_phone', 'message', 'status', 'attempt_count', 'last_error', 'sent_at', 'created_by'],
};

const assertSafeLocalTarget = () => {
  if (env.nodeEnv === 'production') {
    throw new Error('Schema validation is blocked when NODE_ENV=production.');
  }

  if (!ALLOWED_LOCAL_HOSTS.has(env.db.host) || !ALLOWED_LOCAL_PORTS.has(Number(env.db.port))) {
    throw new Error(`Schema validation is blocked for non-local database target ${env.db.host}:${env.db.port}.`);
  }
};

const main = async () => {
  assertSafeLocalTarget();

  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.name,
    charset: 'utf8mb4',
  });

  try {
    const [rows] = await connection.query(
      `SELECT TABLE_NAME, COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ?`,
      [env.db.name]
    );

    const columnsByTable = new Map();
    for (const row of rows) {
      const tableName = row.TABLE_NAME;
      if (!columnsByTable.has(tableName)) {
        columnsByTable.set(tableName, new Set());
      }
      columnsByTable.get(tableName).add(row.COLUMN_NAME);
    }

    const missingTables = [];
    const missingColumns = [];

    for (const [tableName, requiredColumns] of Object.entries(REQUIRED_SCHEMA)) {
      const existingColumns = columnsByTable.get(tableName);
      if (!existingColumns) {
        missingTables.push(tableName);
        continue;
      }

      for (const columnName of requiredColumns) {
        if (!existingColumns.has(columnName)) {
          missingColumns.push(`${tableName}.${columnName}`);
        }
      }
    }

    const ok = missingTables.length === 0 && missingColumns.length === 0;
    console.log(JSON.stringify({
      ok,
      database: env.db.name,
      host: env.db.host,
      port: env.db.port,
      checked_tables: Object.keys(REQUIRED_SCHEMA).length,
      missing_tables: missingTables,
      missing_columns: missingColumns,
    }, null, 2));

    if (!ok) {
      process.exitCode = 1;
    }
  } finally {
    await connection.end();
  }
};

main().catch((error) => {
  console.error(JSON.stringify({
    ok: false,
    message: error.message,
  }, null, 2));
  process.exitCode = 1;
});
