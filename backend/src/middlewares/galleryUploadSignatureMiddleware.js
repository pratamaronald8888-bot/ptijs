const { validateRequestFileSignatures } = require('../utils/uploadSecurity');

const allowedMimeToExtension = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
};

module.exports = (req, res, next) => {
  const errorMessage = validateRequestFileSignatures({
    req,
    allowedMimeToExtension,
    invalidMessage: 'Konten file galeri tidak cocok dengan tipe file yang dikirim.',
  });

  if (errorMessage) {
    return res.status(400).json({
      success: false,
      message: errorMessage,
    });
  }

  next();
};
