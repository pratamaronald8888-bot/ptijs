const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const profilePictureUpload = require('../middlewares/profilePictureUpload');
const profilePictureSignatureMiddleware = require('../middlewares/profilePictureSignatureMiddleware');
const featureFlagMiddleware = require('../middlewares/featureFlagMiddleware');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimitMiddleware');
const { sendMulterError } = require('../utils/uploadSecurity');
const {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  deactivateUser,
  activateUser,
  getMyProfile,
  getMyMemberSummary,
  updateMyPassword,
  uploadProfilePicture,
  deleteProfilePicture,
  exportApplicationData,
  resetApplicationData,
} = require('../controllers/userController');

const dangerousAdminLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: byUserOrIp('danger-admin'),
  message: 'Terlalu banyak aksi admin sensitif. Silakan coba lagi nanti.',
});

/**
 * All user routes require authentication
 */

/**
 * GET /api/users/me
 * Get current logged-in user profile
 */
router.get('/me', authMiddleware, getMyProfile);
router.get('/me/summary', authMiddleware, getMyMemberSummary);
router.put('/me/password', authMiddleware, updateMyPassword);

router.post('/admin/settings/export', authMiddleware, roleMiddleware(['admin']), dangerousAdminLimiter, exportApplicationData);
router.post(
  '/admin/settings/reset',
  authMiddleware,
  roleMiddleware(['admin']),
  featureFlagMiddleware('enableDangerousAdminRoutes', 'Application reset is disabled by default.'),
  dangerousAdminLimiter,
  resetApplicationData
);

/**
 * GET /api/users
 * Get all users (admin only)
 * Query params: search, role, status
 */
router.get('/', authMiddleware, roleMiddleware(['admin']), getAllUsers);

/**
 * GET /api/users/:id
 * Get user by ID (admin or own profile)
 */
router.get('/:id', authMiddleware, getUserById);

/**
 * POST /api/users
 * Create new user (admin only)
 */
router.post('/', authMiddleware, roleMiddleware(['admin']), createUser);

/**
 * PUT /api/users/:id
 * Update user (admin or own profile)
 */
router.put('/:id', authMiddleware, updateUser);

/**
 * POST /api/users/:id/profile-picture
 * Upload or replace profile picture (admin or own profile)
 */
router.post(
  '/:id/profile-picture',
  authMiddleware,
  (req, res, next) => {
    profilePictureUpload.single('profile_picture')(req, res, (error) => {
      if (error) {
        return sendMulterError(
          res,
          error,
          'Upload foto profil tidak valid.',
          'Ukuran foto profil terlalu besar. Maksimal 2 MB.'
        );
      }

      return profilePictureSignatureMiddleware(req, res, next);
    });
  },
  uploadProfilePicture
);

/**
 * DELETE /api/users/:id/profile-picture
 * Delete profile picture (admin or own profile)
 */
router.delete('/:id/profile-picture', authMiddleware, deleteProfilePicture);

/**
 * PUT /api/users/:id/deactivate
 * Deactivate user (admin only)
 */
router.put('/:id/deactivate', authMiddleware, roleMiddleware(['admin']), deactivateUser);
router.put('/:id/activate', authMiddleware, roleMiddleware(['admin']), activateUser);

module.exports = router;
