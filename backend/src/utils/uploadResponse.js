const ONE_HOUR_IN_SECONDS = 60 * 60;

const setUploadResponseHeaders = (res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', `public, max-age=${ONE_HOUR_IN_SECONDS}`);
};

const uploadStaticOptions = {
  dotfiles: 'deny',
  etag: true,
  fallthrough: false,
  index: false,
  maxAge: `${ONE_HOUR_IN_SECONDS}s`,
  setHeaders: setUploadResponseHeaders,
};

module.exports = {
  ONE_HOUR_IN_SECONDS,
  setUploadResponseHeaders,
  uploadStaticOptions,
};
