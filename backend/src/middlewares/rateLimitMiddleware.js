const buckets = new Map();

const pruneExpiredEntries = (bucket, now) => {
  while (bucket.length > 0 && bucket[0] <= now) {
    bucket.shift();
  }
};

const createRateLimiter = ({
  windowMs,
  max,
  keyGenerator,
  message,
}) => {
  return (req, res, next) => {
    const now = Date.now();
    const key = keyGenerator
      ? keyGenerator(req)
      : `${req.ip}:${req.baseUrl}${req.route?.path || req.path}`;

    const bucket = buckets.get(key) || [];
    pruneExpiredEntries(bucket, now);

    if (bucket.length >= max) {
      return res.status(429).json({
        success: false,
        message: message || 'Terlalu banyak permintaan. Silakan coba lagi nanti.',
      });
    }

    bucket.push(now + windowMs);
    buckets.set(key, bucket);
    next();
  };
};

const byIp = (prefix) => (req) => `${prefix}:${req.ip}`;
const byUserOrIp = (prefix) => (req) => `${prefix}:${req.user?.id || req.ip}`;

module.exports = {
  createRateLimiter,
  byIp,
  byUserOrIp,
};
