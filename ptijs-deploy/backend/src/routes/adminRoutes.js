const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const { getUpcomingBirthdays } = require('../controllers/userController');

const router = express.Router();

router.get(
  '/members/upcoming-birthdays',
  authMiddleware,
  roleMiddleware(['admin']),
  getUpcomingBirthdays
);

module.exports = router;
