const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const servicePointsController = require('../controllers/servicePointsController');

const router = express.Router();

// Get current member's service points
router.get('/me', authMiddleware, servicePointsController.getPoints);

// Get service points history / transactions
router.get('/me/history', authMiddleware, servicePointsController.getPointsHistory);
router.get('/me/requests', authMiddleware, servicePointsController.getMyRewardRequests);

// Claim a reward (spend points)
router.post('/claim', authMiddleware, servicePointsController.claimReward);
router.post('/request', authMiddleware, servicePointsController.requestRewardClaim);
router.post('/admin/claim', authMiddleware, roleMiddleware(['admin']), servicePointsController.adminClaimReward);
router.get('/requests', authMiddleware, roleMiddleware(['admin']), servicePointsController.getAllRewardRequests);
router.post('/requests/:request_id/approve', authMiddleware, roleMiddleware(['admin']), servicePointsController.approveRewardRequest);
router.post('/requests/:request_id/reject', authMiddleware, roleMiddleware(['admin']), servicePointsController.rejectRewardRequest);

// Get reward catalog (public)
router.get('/rewards/catalog', servicePointsController.getRewardCatalog);

// Get all members' service points (admin only)
router.get('/', authMiddleware, roleMiddleware(['admin']), servicePointsController.getAllPoints);

// Get top earners / leaderboard (public)
router.get('/leaderboard/:limit?', servicePointsController.getTopEarners);

module.exports = router;
