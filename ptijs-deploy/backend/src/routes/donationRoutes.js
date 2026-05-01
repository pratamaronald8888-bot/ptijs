const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const donationController = require('../controllers/donationController');

const router = express.Router();

// Create a donation (member)
router.post('/', authMiddleware, donationController.createDonation);

// Get current member's donation history
router.get('/me/history', authMiddleware, donationController.getDonations);

// Get current member's donation statistics
router.get('/me/stats', authMiddleware, donationController.getDonationStats);

// Get all donations (admin only)
router.get('/', authMiddleware, roleMiddleware(['admin']), donationController.getAllDonations);

// Get donation summary / statistics (admin only)
router.get('/admin/summary', authMiddleware, roleMiddleware(['admin']), donationController.getDonationSummary);

// Get donations by date range (admin only)
router.post('/admin/range', authMiddleware, roleMiddleware(['admin']), donationController.getDonationsByDateRange);

// Get monthly report (admin only)
router.get('/admin/monthly', authMiddleware, roleMiddleware(['admin']), donationController.getMonthlyReport);

module.exports = router;
