const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const eventsController = require('../controllers/eventsController');
const eventsUploadMiddleware = require('../middlewares/eventsUploadMiddleware');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimitMiddleware');

const router = express.Router();

const eventsAdminMutationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: byUserOrIp('events-admin-mutate'),
  message: 'Terlalu banyak aksi admin event. Mohon tunggu sebentar.',
});

const eventReviewLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 20,
  keyGenerator: byUserOrIp('event-review'),
  message: 'Terlalu banyak pengiriman review. Silakan coba lagi nanti.',
});

// Public listing of published events
router.get('/', eventsController.getPublishedEvents);

// Member-specific registered events summary
router.get('/me', authMiddleware, eventsController.getMyRegisteredEvents);
router.get('/:id/review/me', authMiddleware, eventsController.getMyEventReview);
router.post('/:id/review', authMiddleware, eventReviewLimiter, eventsController.upsertMyEventReview);

// Admin event management
router.get('/admin/all', authMiddleware, roleMiddleware(['admin']), eventsController.getAllEvents);
router.get('/admin/:id/reviews', authMiddleware, roleMiddleware(['admin']), eventsController.getEventReviewsAdmin);
router.post('/admin', authMiddleware, roleMiddleware(['admin']), eventsAdminMutationLimiter, eventsUploadMiddleware, eventsController.createEvent);
router.put('/admin/reorder', authMiddleware, roleMiddleware(['admin']), eventsAdminMutationLimiter, eventsController.reorderEvents);
router.put('/admin/:id', authMiddleware, roleMiddleware(['admin']), eventsAdminMutationLimiter, eventsUploadMiddleware, eventsController.updateEvent);
router.delete('/admin/:id', authMiddleware, roleMiddleware(['admin']), eventsAdminMutationLimiter, eventsController.deleteEvent);

module.exports = router;
