const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const ensureDirectory = (directoryPath) => {
  if (!fs.existsSync(directoryPath)) {
    fs.mkdirSync(directoryPath, { recursive: true });
  }
};

const buildSafeFilename = (prefix, mimetype, allowedMimeToExtension) => {
  const extension = allowedMimeToExtension[mimetype];
  const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
  return `${prefix}-${uniqueSuffix}${extension}`;
};

const createMappedDiskStorage = ({ uploadDir, filenamePrefix, allowedMimeToExtension }) => {
  ensureDirectory(uploadDir);

  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, uploadDir);
    },
    filename: (_req, file, cb) => {
      cb(null, buildSafeFilename(filenamePrefix, file.mimetype, allowedMimeToExtension));
    },
  });
};

const createMimeAndExtensionFilter = (allowedMimeToExtension, errorMessage) => {
  return (_req, file, cb) => {
    const extension = path.extname(file.originalname || '').toLowerCase();
    const expectedExtension = allowedMimeToExtension[file.mimetype];

    if (expectedExtension && extension === expectedExtension) {
      cb(null, true);
      return;
    }

    cb(new Error(errorMessage));
  };
};

const sendMulterError = (res, error, fallbackMessage, sizeMessage) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: sizeMessage,
      });
    }

    return res.status(400).json({
      success: false,
      message: 'Upload file gagal diproses.',
    });
  }

  return res.status(400).json({
    success: false,
    message: error.message || fallbackMessage,
  });
};

const readFileHeader = (filePath, length = 32) => {
  const fileDescriptor = fs.openSync(filePath, 'r');

  try {
    const buffer = Buffer.alloc(length);
    const bytesRead = fs.readSync(fileDescriptor, buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    fs.closeSync(fileDescriptor);
  }
};

const isJpeg = (buffer) =>
  buffer.length >= 3 &&
  buffer[0] === 0xff &&
  buffer[1] === 0xd8 &&
  buffer[2] === 0xff;

const isPng = (buffer) =>
  buffer.length >= 8 &&
  buffer[0] === 0x89 &&
  buffer[1] === 0x50 &&
  buffer[2] === 0x4e &&
  buffer[3] === 0x47 &&
  buffer[4] === 0x0d &&
  buffer[5] === 0x0a &&
  buffer[6] === 0x1a &&
  buffer[7] === 0x0a;

const isGif = (buffer) =>
  buffer.length >= 6 &&
  (buffer.subarray(0, 6).toString('ascii') === 'GIF87a' ||
    buffer.subarray(0, 6).toString('ascii') === 'GIF89a');

const isWebp = (buffer) =>
  buffer.length >= 12 &&
  buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
  buffer.subarray(8, 12).toString('ascii') === 'WEBP';

const isMp4 = (buffer) =>
  buffer.length >= 12 &&
  buffer.subarray(4, 8).toString('ascii') === 'ftyp';

const isWebm = (buffer) =>
  buffer.length >= 4 &&
  buffer[0] === 0x1a &&
  buffer[1] === 0x45 &&
  buffer[2] === 0xdf &&
  buffer[3] === 0xa3;

const signatureValidators = {
  'image/jpeg': isJpeg,
  'image/png': isPng,
  'image/gif': isGif,
  'image/webp': isWebp,
  'video/mp4': isMp4,
  'video/webm': isWebm,
};

const verifyFileSignature = (filePath, mimetype) => {
  const validator = signatureValidators[mimetype];

  if (!validator) {
    return false;
  }

  const header = readFileHeader(filePath);
  return validator(header);
};

const validateUploadedFileSignature = ({ file, allowedMimeToExtension, invalidMessage }) => {
  if (!file) {
    return null;
  }

  const expectedExtension = allowedMimeToExtension[file.mimetype];
  if (!expectedExtension || path.extname(file.path).toLowerCase() !== expectedExtension) {
    return invalidMessage;
  }

  if (!verifyFileSignature(file.path, file.mimetype)) {
    return invalidMessage;
  }

  return null;
};

const cleanupUploadedFile = (filePath) => {
  if (!filePath) {
    return;
  }

  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best effort cleanup.
  }
};

const collectUploadedFiles = (req) => {
  if (req.file) {
    return [req.file];
  }

  if (Array.isArray(req.files)) {
    return req.files;
  }

  if (req.files && typeof req.files === 'object') {
    return Object.values(req.files).flat();
  }

  return [];
};

const validateRequestFileSignatures = ({ req, allowedMimeToExtension, invalidMessage }) => {
  const files = collectUploadedFiles(req);

  for (const file of files) {
    const errorMessage = validateUploadedFileSignature({
      file,
      allowedMimeToExtension,
      invalidMessage,
    });

    if (errorMessage) {
      files.forEach((uploadedFile) => cleanupUploadedFile(uploadedFile?.path));
      return errorMessage;
    }
  }

  return null;
};

module.exports = {
  buildSafeFilename,
  cleanupUploadedFile,
  collectUploadedFiles,
  createMappedDiskStorage,
  createMimeAndExtensionFilter,
  ensureDirectory,
  sendMulterError,
  validateRequestFileSignatures,
  validateUploadedFileSignature,
  verifyFileSignature,
};
