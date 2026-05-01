const pool = require('../config/database');

const DEFAULT_SETTINGS = {
  temple_name: 'Pemuda Tridharma Indonesia Jakarta Selatan',
  temple_address: '',
  temple_phone: '',
  temple_email: '',
  notification_email_enabled: '1',
  event_reminder_enabled: '1',
  donation_notification_enabled: '1',
  inventory_alert_enabled: '0',
};

const PUBLIC_SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

const ensureAppSettingsTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      setting_key VARCHAR(120) NOT NULL,
      setting_value VARCHAR(255) NOT NULL,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_app_settings_key (setting_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
};

const getAdminSettings = async () => {
  await ensureAppSettingsTable();
  const [rows] = await pool.query(
    `SELECT setting_key, setting_value
     FROM app_settings
     WHERE setting_key IN (${PUBLIC_SETTING_KEYS.map(() => '?').join(', ')})`,
    PUBLIC_SETTING_KEYS
  );

  const settings = { ...DEFAULT_SETTINGS };
  rows.forEach((row) => {
    settings[row.setting_key] = row.setting_value;
  });

  return {
    temple: {
      name: settings.temple_name,
      address: settings.temple_address,
      phone: settings.temple_phone,
      email: settings.temple_email,
    },
    notifications: {
      email_enabled: settings.notification_email_enabled === '1',
      event_reminder_enabled: settings.event_reminder_enabled === '1',
      donation_notification_enabled: settings.donation_notification_enabled === '1',
      inventory_alert_enabled: settings.inventory_alert_enabled === '1',
    },
  };
};

const normalizeBooleanSetting = (value) => (value === true || value === 1 || value === '1' || value === 'true' ? '1' : '0');

const normalizeTextSetting = (value, maxLength = 255) => {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().slice(0, maxLength);
};

const updateAdminSettings = async (payload = {}) => {
  await ensureAppSettingsTable();
  const temple = payload.temple || {};
  const notifications = payload.notifications || {};

  const nextSettings = {
    temple_name: normalizeTextSetting(temple.name, 120),
    temple_address: normalizeTextSetting(temple.address, 255),
    temple_phone: normalizeTextSetting(temple.phone, 40),
    temple_email: normalizeTextSetting(temple.email, 120),
    notification_email_enabled: normalizeBooleanSetting(notifications.email_enabled),
    event_reminder_enabled: normalizeBooleanSetting(notifications.event_reminder_enabled),
    donation_notification_enabled: normalizeBooleanSetting(notifications.donation_notification_enabled),
    inventory_alert_enabled: normalizeBooleanSetting(notifications.inventory_alert_enabled),
  };

  if (!nextSettings.temple_name) {
    nextSettings.temple_name = DEFAULT_SETTINGS.temple_name;
  }

  const entries = Object.entries(nextSettings);
  for (const [key, value] of entries) {
    await pool.query(
      `INSERT INTO app_settings (setting_key, setting_value)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [key, value]
    );
  }

  return getAdminSettings();
};

module.exports = {
  getAdminSettings,
  updateAdminSettings,
};
