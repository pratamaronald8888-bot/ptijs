const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const { getRecentAdminAudits } = require('../controllers/adminAuditController');
const { exportOperationalCsv } = require('../controllers/adminExportController');
const adminSettingsController = require('../controllers/adminSettingsController');
const { getUpcomingBirthdays } = require('../controllers/userController');

const router = express.Router();

router.get(
  '/audit-log',
  authMiddleware,
  roleMiddleware(['admin']),
  getRecentAdminAudits
);

router.get(
  '/settings',
  authMiddleware,
  roleMiddleware(['admin']),
  adminSettingsController.getSettings
);

router.put(
  '/settings',
  authMiddleware,
  roleMiddleware(['admin']),
  adminSettingsController.updateSettings
);

router.get(
  '/exports/:resource.csv',
  authMiddleware,
  roleMiddleware(['admin']),
  exportOperationalCsv
);

router.get(
  '/members/upcoming-birthdays',
  authMiddleware,
  roleMiddleware(['admin']),
  getUpcomingBirthdays
);

module.exports = router;
