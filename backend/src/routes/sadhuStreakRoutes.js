const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const featureFlagMiddleware = require('../middlewares/featureFlagMiddleware');
const sadhuStreakController = require('../controllers/sadhuStreakController');

const router = express.Router();

// Get current user's streak (member)
router.get('/me', authMiddleware, sadhuStreakController.getStreak);

router.post('/life-points/use', authMiddleware, sadhuStreakController.useLifePoint);
router.post('/life-points/decline', authMiddleware, sadhuStreakController.declineLifePoint);

// Get member leaderboard summary (member)
router.get('/leaderboard', authMiddleware, sadhuStreakController.getLeaderboard);

router.get('/admin/settings', authMiddleware, roleMiddleware(['admin']), sadhuStreakController.getLifePointSettings);
router.put('/admin/settings', authMiddleware, roleMiddleware(['admin']), sadhuStreakController.updateLifePointSettings);
router.post('/admin/recalculate', authMiddleware, roleMiddleware(['admin']), sadhuStreakController.recalculateStreaks);

// Get all members' streaks (admin only)
router.get('/', authMiddleware, roleMiddleware(['admin']), sadhuStreakController.getAllStreaks);

// Get top streaks / leaderboard (public)
router.get('/top/:limit?', sadhuStreakController.getTopStreaks);

// Reset streak (member)
router.post(
  '/reset',
  authMiddleware,
  featureFlagMiddleware('enableMemberStreakReset', 'Member streak reset is disabled by default.'),
  sadhuStreakController.resetStreak
);

module.exports = router;
