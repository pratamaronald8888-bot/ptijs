const { getAdminSettings, updateAdminSettings } = require('../services/adminSettingsService');
const { recordAdminAudit } = require('../services/adminAuditService');
const { validateEmail } = require('../utils/validators');
const logger = require('../utils/logger');

const getSettings = async (_req, res) => {
  try {
    const settings = await getAdminSettings();
    return res.status(200).json({
      success: true,
      data: {
        settings,
      },
    });
  } catch (error) {
    logger.error('Get admin settings error', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil pengaturan admin.' });
  }
};

const updateSettings = async (req, res) => {
  try {
    const email = typeof req.body?.temple?.email === 'string' ? req.body.temple.email.trim() : '';
    if (email && !validateEmail(email)) {
      return res.status(400).json({ success: false, message: 'Email kontak vihara tidak valid.' });
    }

    const settings = await updateAdminSettings(req.body || {});
    await recordAdminAudit(req, {
      action: 'settings.update',
      entity_type: 'app_settings',
      metadata: {
        updated_sections: ['temple', 'notifications'],
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Pengaturan berhasil diperbarui.',
      data: {
        settings,
      },
    });
  } catch (error) {
    logger.error('Update admin settings error', error, { admin_id: req.user?.id });
    return res.status(500).json({ success: false, message: 'Gagal memperbarui pengaturan admin.' });
  }
};

module.exports = {
  getSettings,
  updateSettings,
};
