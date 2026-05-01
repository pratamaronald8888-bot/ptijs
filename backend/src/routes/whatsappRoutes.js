const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimitMiddleware');
const whatsappController = require('../controllers/whatsappController');

const router = express.Router();

const whatsappAdminLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: byUserOrIp('whatsapp-admin'),
  message: 'Terlalu banyak aksi WhatsApp. Mohon tunggu sebentar.',
});

router.use(authMiddleware, roleMiddleware(['admin']));

router.get('/status', whatsappController.getStatus);
router.get('/recipients', whatsappController.getRecipients);
router.get('/broadcasts', whatsappController.getBroadcasts);
router.get('/messages', whatsappController.getMessages);
router.post('/broadcasts', whatsappAdminLimiter, whatsappController.createBroadcast);
router.post('/process-queue', whatsappAdminLimiter, whatsappController.processQueue);

module.exports = router;
