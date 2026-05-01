const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const monitoringController = require('../controllers/monitoringController');

const router = express.Router();

router.use(authMiddleware, roleMiddleware(['admin']));

router.get('/summary', monitoringController.getMonitoringSummary);
router.get('/recent-issues', monitoringController.getRecentIssues);
router.get('/health', monitoringController.getHealth);

module.exports = router;
