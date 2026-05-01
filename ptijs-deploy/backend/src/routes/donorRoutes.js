const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const featureFlagMiddleware = require('../middlewares/featureFlagMiddleware');
const { requireActiveDonor } = require('../middlewares/donorAccessMiddleware');
const donationProofUploadMiddleware = require('../middlewares/donationProofUploadMiddleware');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimitMiddleware');
const donorController = require('../controllers/donorController');

const router = express.Router();

const donorRequestLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  keyGenerator: byUserOrIp('donor-request'),
  message: 'Terlalu banyak permintaan status donor. Silakan coba lagi nanti.',
});

const donorSubmissionLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: byUserOrIp('donor-submission'),
  message: 'Terlalu banyak pengiriman bukti donasi. Silakan coba lagi nanti.',
});

const donorReviewLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 60,
  keyGenerator: byUserOrIp('donor-review'),
  message: 'Terlalu banyak aksi review donor oleh admin. Mohon tunggu sebentar.',
});

router.get('/me/overview', authMiddleware, donorController.getMyDonorOverview);
router.get('/me/submissions', authMiddleware, donorController.getMyDonationSubmissions);
router.get('/me/submissions/:id/proof', authMiddleware, donorController.streamMyDonationProof);
router.post('/me/request', authMiddleware, donorRequestLimiter, donorController.createDonorStatusRequest);
router.get('/me/reminder-settings', authMiddleware, requireActiveDonor, donorController.getMyReminderSettings);
router.put('/me/reminder-settings', authMiddleware, requireActiveDonor, donorController.updateMyReminderSettings);
router.post('/me/submissions', authMiddleware, requireActiveDonor, donorSubmissionLimiter, donationProofUploadMiddleware, donorController.submitDonationProof);

router.get('/admin/requests', authMiddleware, roleMiddleware(['admin']), donorController.getAdminDonorRequests);
router.get('/admin/insights', authMiddleware, roleMiddleware(['admin']), donorController.getAdminDonorInsights);
router.get(
  '/admin/debug/integrity',
  authMiddleware,
  roleMiddleware(['admin']),
  featureFlagMiddleware('enableDangerousAdminRoutes', 'Donor integrity debug route is disabled by default.'),
  donorController.getAdminDonorIntegrityDebug
);
router.post('/admin/requests/:id/review', authMiddleware, roleMiddleware(['admin']), donorReviewLimiter, donorController.reviewDonorRequest);
router.get('/admin/submissions', authMiddleware, roleMiddleware(['admin']), donorController.getAdminDonationSubmissions);
router.get('/admin/submissions/:id/proof', authMiddleware, roleMiddleware(['admin']), donorController.streamAdminDonationProof);
router.post('/admin/submissions/:id/review', authMiddleware, roleMiddleware(['admin']), donorReviewLimiter, donorController.reviewDonationSubmission);
router.get('/admin/contacts', authMiddleware, roleMiddleware(['admin']), donorController.getAdminDonorContacts);
router.post('/admin/manual-donations', authMiddleware, roleMiddleware(['admin']), donorReviewLimiter, donorController.createAdminManualDonation);
router.delete('/admin/manual-donations/:id', authMiddleware, roleMiddleware(['admin']), donorReviewLimiter, donorController.cancelAdminManualDonation);

module.exports = router;
