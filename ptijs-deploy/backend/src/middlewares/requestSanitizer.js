const BLOCKED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

const sanitizeValue = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }

  if (!value || typeof value !== 'object') {
    if (typeof value === 'string') {
      return value.replace(/\u0000/g, '');
    }

    return value;
  }

  const sanitizedEntries = Object.entries(value)
    .filter(([key]) => !BLOCKED_KEYS.has(key))
    .map(([key, nestedValue]) => [key, sanitizeValue(nestedValue)]);

  return Object.fromEntries(sanitizedEntries);
};

module.exports = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }

  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeValue(req.query);
  }

  next();
};
