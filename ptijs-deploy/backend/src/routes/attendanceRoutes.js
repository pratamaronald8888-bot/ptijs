const express = require('express');
const router = express.Router();
const attendanceController = require('../controllers/attendanceController');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimitMiddleware');

const adminAttendanceMutationLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: byUserOrIp('attendance-admin-mutate'),
  message: 'Terlalu banyak aksi admin absensi. Mohon tunggu sebentar.',
});

const qrAttendanceLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 10,
  keyGenerator: byUserOrIp('attendance-qr'),
  message: 'Terlalu banyak percobaan absensi QR. Silakan coba lagi sebentar lagi.',
});

// All routes require authentication
router.use(authMiddleware);

// Admin routes - start/close sessions, manual attendance
router.post('/sessions/start', roleMiddleware(['admin']), adminAttendanceMutationLimiter, attendanceController.startSession);
router.get('/analytics/summary', roleMiddleware(['admin']), attendanceController.getAttendanceAnalyticsSummary);
router.get('/analytics/trend', roleMiddleware(['admin']), attendanceController.getAttendanceAnalyticsTrend);
router.get('/analytics/arrival-distribution', roleMiddleware(['admin']), attendanceController.getAttendanceAnalyticsArrivalDistribution);
router.get('/analytics/on-time-rate', roleMiddleware(['admin']), attendanceController.getAttendanceAnalyticsOnTimeRate);
router.get('/analytics/top-members', roleMiddleware(['admin']), attendanceController.getAttendanceAnalyticsTopMembers);
router.get('/analytics/insights', roleMiddleware(['admin']), attendanceController.getAttendanceAnalyticsInsights);
router.get('/analytics/overview', roleMiddleware(['admin']), attendanceController.getAttendanceAnalyticsOverview);
router.get('/sessions/active', attendanceController.getActiveSession);
router.post('/sessions/active/rotate-qr', roleMiddleware(['admin']), adminAttendanceMutationLimiter, attendanceController.rotateActiveSessionQr);
router.get('/sessions', roleMiddleware(['admin']), attendanceController.getAllSessions);
router.put('/sessions/:session_id/close', roleMiddleware(['admin']), adminAttendanceMutationLimiter, attendanceController.closeSession);
router.put('/sessions/:session_id/cancel', roleMiddleware(['admin']), adminAttendanceMutationLimiter, attendanceController.cancelSession);

// Manual attendance (admin only)
router.post('/manual', roleMiddleware(['admin']), adminAttendanceMutationLimiter, attendanceController.recordManualAttendance);

// QR attendance (members)
router.post('/qr/:session_id', qrAttendanceLimiter, attendanceController.recordQRAttendance);

// Get attendance records for a session (admin)
router.get('/sessions/:session_id/attendance', roleMiddleware(['admin']), attendanceController.getSessionAttendance);
router.put('/sessions/:session_id/attendance/:record_id/status', roleMiddleware(['admin']), adminAttendanceMutationLimiter, attendanceController.overrideAttendanceStatus);
router.delete('/sessions/:session_id/attendance/:record_id', roleMiddleware(['admin']), adminAttendanceMutationLimiter, attendanceController.deleteSessionAttendanceRecord);

// Get member's own attendance history
router.get('/me/history', attendanceController.getMemberAttendanceHistory);

module.exports = router;
