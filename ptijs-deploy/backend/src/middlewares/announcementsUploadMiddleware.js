const multer = require('multer');
const path = require('path');
const fs = require('fs');
const {
  createMappedDiskStorage,
  ensureDirectory,
  sendMulterError,
  validateUploadedFileSignature,
} = require('../utils/uploadSecurity');

const uploadDir = path.join(__dirname, '../../public/uploads/announcements');
ensureDirectory(uploadDir);

const allowedMimeToExtension = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};

const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
const VIDEO_MAX_BYTES = 25 * 1024 * 1024;

const storage = createMappedDiskStorage({
  uploadDir,
  filenamePrefix: 'announcement',
  allowedMimeToExtension,
});

const fileFilter = (_req, file, cb) => {
  if (Object.prototype.hasOwnProperty.call(allowedMimeToExtension, file.mimetype)) {
    cb(null, true);
    return;
  }

  cb(new Error('Media pengumuman hanya mendukung file JPG, PNG, WEBP, MP4, atau WEBM.'));
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: VIDEO_MAX_BYTES,
  },
});

const removeUploadedFile = (filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
};

module.exports = (req, res, next) => {
  upload.single('media')(req, res, (error) => {
    if (error) {
      return sendMulterError(
        res,
        error,
        'Upload media pengumuman tidak valid.',
        'Ukuran file terlalu besar. Gambar maksimal 2 MB setelah kompresi dan video maksimal 25 MB.'
      );
    }

    if (req.file) {
      const signatureError = validateUploadedFileSignature({
        file: req.file,
        allowedMimeToExtension,
        invalidMessage: 'Konten media pengumuman tidak cocok dengan tipe file yang dikirim.',
      });

      if (signatureError) {
        removeUploadedFile(req.file.path);
        return res.status(400).json({
          success: false,
          message: signatureError,
        });
      }

      const isVideo = req.file.mimetype.startsWith('video/');
      const maxBytes = isVideo ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES;

      if (req.file.size > maxBytes) {
        removeUploadedFile(req.file.path);
        return res.status(400).json({
          success: false,
          message: isVideo
            ? 'Ukuran video terlalu besar. Maksimal 25 MB.'
            : 'Ukuran gambar setelah kompresi masih terlalu besar. Maksimal 2 MB.',
        });
      }
    }

    return next();
  });
};
