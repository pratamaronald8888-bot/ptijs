const express = require('express');
const authMiddleware = require('../middlewares/authMiddleware');
const roleMiddleware = require('../middlewares/roleMiddleware');
const multerMiddleware = require('../middlewares/multerMiddleware');
const galleryUploadSignatureMiddleware = require('../middlewares/galleryUploadSignatureMiddleware');
const { createRateLimiter, byUserOrIp } = require('../middlewares/rateLimitMiddleware');
const { sendMulterError } = require('../utils/uploadSecurity');
const galleryController = require('../controllers/galleryController');

const router = express.Router();

const galleryAdminMutationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 40,
  keyGenerator: byUserOrIp('gallery-admin-mutate'),
  message: 'Terlalu banyak aksi admin galeri. Mohon tunggu sebentar.',
});

// Upload image(s) to gallery (admin only)
router.post(
  '/upload',
  authMiddleware,
  roleMiddleware(['admin']),
  galleryAdminMutationLimiter,
  (req, res, next) => {
    multerMiddleware.fields([
      { name: 'images', maxCount: 20 },
      { name: 'image', maxCount: 1 },
    ])(req, res, (error) => {
      if (error) {
        return sendMulterError(
          res,
          error,
          'Upload galeri tidak valid.',
          'Ukuran file terlalu besar. Maksimal 5 MB per gambar.'
        );
      }

      return galleryUploadSignatureMiddleware(req, res, next);
    });
  },
  galleryController.uploadImage
);

// Get all gallery images (public)
router.get('/', galleryController.getGallery);

// Search gallery (public)
router.get('/search/query', galleryController.searchGallery);

// Get gallery statistics (admin only)
router.get('/admin/stats', authMiddleware, roleMiddleware(['admin']), galleryController.getGalleryStats);

// Bulk delete images (admin only)
router.post('/admin/bulk-delete', authMiddleware, roleMiddleware(['admin']), galleryAdminMutationLimiter, galleryController.bulkDeleteImages);

// Delete single image inside a post
router.delete('/items/:itemId', authMiddleware, roleMiddleware(['admin']), galleryAdminMutationLimiter, galleryController.deleteSinglePostImage);

// Get single image by ID (public)
router.get('/:id', galleryController.getImageById);

// Update image metadata (admin only)
router.put('/:id', authMiddleware, roleMiddleware(['admin']), galleryAdminMutationLimiter, galleryController.updateImage);

// Delete image (admin only)
router.delete('/:id', authMiddleware, roleMiddleware(['admin']), galleryAdminMutationLimiter, galleryController.deleteImage);

module.exports = router;
