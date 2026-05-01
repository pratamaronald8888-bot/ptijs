const { getRecentAdminAuditEntries } = require('../services/adminAuditService');
const logger = require('../utils/logger');

const getRecentAdminAudits = async (req, res) => {
  try {
    const audits = await getRecentAdminAuditEntries({
      days: req.query?.days,
      limit: req.query?.limit,
      action: req.query?.action,
      status: req.query?.status,
      actor: req.query?.actor,
    });

    return res.status(200).json({
      success: true,
      data: {
        audits,
      },
    });
  } catch (error) {
    logger.error('Get admin audit log error', error, { admin_id: req.user?.id });
    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil aktivitas admin.',
    });
  }
};

module.exports = {
  getRecentAdminAudits,
};
