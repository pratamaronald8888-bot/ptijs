const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const announcementsController = require('../controllers/announcementsController');
const announcementsUploadMiddleware = require('../middlewares/announcementsUploadMiddleware');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimitMiddleware');

const router = express.Router();

const announcementsAdminMutationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: byUserOrIp('announcements-admin-mutate'),
  message: 'Terlalu banyak aksi admin pengumuman. Mohon tunggu sebentar.',
});

router.get('/', announcementsController.getPublishedAnnouncements);
router.get('/admin/all', authMiddleware, roleMiddleware(['admin']), announcementsController.getAllAnnouncements);
router.post('/admin', authMiddleware, roleMiddleware(['admin']), announcementsAdminMutationLimiter, announcementsUploadMiddleware, announcementsController.createAnnouncement);
router.put('/admin/:id', authMiddleware, roleMiddleware(['admin']), announcementsAdminMutationLimiter, announcementsUploadMiddleware, announcementsController.updateAnnouncement);
router.delete('/admin/:id', authMiddleware, roleMiddleware(['admin']), announcementsAdminMutationLimiter, announcementsController.deleteAnnouncement);

module.exports = router;
