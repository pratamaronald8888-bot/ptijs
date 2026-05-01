const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const dhammapadaGamificationController = require('../controllers/dhammapadaGamificationController');

const router = express.Router();

router.get(
  '/me/gamification',
  authMiddleware,
  roleMiddleware(['admin', 'member']),
  dhammapadaGamificationController.getMyGamification
);

router.get(
  '/me/stats',
  authMiddleware,
  roleMiddleware(['admin', 'member']),
  dhammapadaGamificationController.getMyGamification
);

router.post(
  '/posts/:postId/read',
  authMiddleware,
  roleMiddleware(['admin', 'member']),
  dhammapadaGamificationController.trackDailyRead
);

module.exports = router;
