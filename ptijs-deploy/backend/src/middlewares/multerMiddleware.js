const multer = require('multer');
const path = require('path');
const {
  createMappedDiskStorage,
  createMimeAndExtensionFilter,
} = require('../utils/uploadSecurity');

const uploadDir = path.join(__dirname, '../../public/uploads/gallery');
const allowedMimeToExtension = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
};

const storage = createMappedDiskStorage({
  uploadDir,
  filenamePrefix: 'gallery',
  allowedMimeToExtension,
});

const fileFilter = createMimeAndExtensionFilter(
  allowedMimeToExtension,
  'Hanya file gambar JPG, PNG, GIF, atau WEBP yang diizinkan.'
);

module.exports = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});
