const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const notificationsController = require('../controllers/notificationsController');

const router = express.Router();

router.get('/me', authMiddleware, notificationsController.getMyNotifications);

module.exports = router;
