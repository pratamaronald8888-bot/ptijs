const multer = require('multer');
const path = require('path');
const {
  createMappedDiskStorage,
  ensureDirectory,
  sendMulterError,
  validateUploadedFileSignature,
} = require('../utils/uploadSecurity');
const fs = require('fs');

const uploadDir = path.join(__dirname, '../../private/donation-proofs');
ensureDirectory(uploadDir);

const allowedMimeToExtension = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = createMappedDiskStorage({
  uploadDir,
  filenamePrefix: 'donation-proof',
  allowedMimeToExtension,
});

const fileFilter = (_req, file, cb) => {
  if (Object.prototype.hasOwnProperty.call(allowedMimeToExtension, file.mimetype)) {
    cb(null, true);
    return;
  }

  cb(new Error('Donation proof only supports JPG, PNG, or WEBP image files.'));
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 2 * 1024 * 1024,
  },
});

module.exports = (req, res, next) => {
  upload.single('proof_image')(req, res, (error) => {
    if (!error) {
      const signatureError = validateUploadedFileSignature({
        file: req.file,
        allowedMimeToExtension,
        invalidMessage: 'Uploaded proof image content does not match the declared file type.',
      });

      if (signatureError) {
        if (req.file?.path) {
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            // Best effort cleanup.
          }
        }
        return res.status(400).json({
          success: false,
          message: signatureError,
        });
      }

      next();
      return;
    }

    return sendMulterError(
      res,
      error,
      'Invalid proof image upload.',
      'Compressed proof image is too large. Maximum allowed size is 2 MB.'
    );
  });
};
