const { validatePhone } = require('./validators');

const normalizePhone = (value) => {
  if (value === null || typeof value === 'undefined') {
    return null;
  }

  const raw = String(value).trim();
  if (!raw) {
    return null;
  }

  const sanitized = raw.replace(/[^\d+]/g, '');
  if (!sanitized) {
    return null;
  }

  let normalized = sanitized.startsWith('+') ? sanitized.slice(1) : sanitized;

  if (normalized.startsWith('0')) {
    normalized = `62${normalized.slice(1)}`;
  } else if (!normalized.startsWith('62')) {
    normalized = `62${normalized}`;
  }

  if (!normalized.startsWith('62') || normalized.length <= 2) {
    return null;
  }

  return `+62 ${normalized.slice(2)}`;
};

const isPhoneLoginInput = (value) => {
  if (typeof value !== 'string') {
    return false;
  }

  return /^[+\d][\d\s()+-]*$/.test(value.trim());
};

const ensureValidNormalizedPhone = (value) => {
  const normalized = normalizePhone(value);
  if (!normalized) {
    return { value: null };
  }

  if (!validatePhone(normalized)) {
    return { error: 'Format nomor telepon tidak valid.' };
  }

  return { value: normalized };
};

const buildGeneratedPassword = () =>
  `Auto-${Math.random().toString(36).slice(2, 10)}!${Date.now().toString().slice(-4)}`;

const buildPlaceholderEmail = (fullName) => {
  const slug = String(fullName || 'donatur')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/(^\.|\.$)/g, '')
    .slice(0, 40) || 'donatur';

  return `${slug}.${Date.now()}@placeholder.local`;
};

const buildDisplayNameFromEmail = (email) => {
  if (!email || typeof email !== 'string') {
    return 'Donatur Baru';
  }

  const localPart = email.split('@')[0] || 'donatur';
  const cleaned = localPart
    .replace(/[._-]+/g, ' ')
    .trim()
    .slice(0, 80);

  return cleaned
    ? cleaned.replace(/\b\w/g, (char) => char.toUpperCase())
    : 'Donatur Baru';
};

const sanitizeUsername = (value) => String(value || '')
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, '')
  .slice(0, 24);

const buildUsernameBase = ({ username, fullName, email } = {}) => {
  const direct = sanitizeUsername(username);
  if (direct) {
    return direct;
  }

  const fromName = sanitizeUsername(fullName);
  if (fromName) {
    return fromName;
  }

  const fromEmail = sanitizeUsername(String(email || '').split('@')[0]);
  if (fromEmail) {
    return fromEmail;
  }

  return 'user';
};

const generateUniqueUsername = async (connection, identity = {}) => {
  const base = buildUsernameBase(identity);
  let candidate = base;
  let suffix = 1;

  while (true) {
    const [rows] = await connection.query(
      'SELECT id FROM users WHERE username = ? LIMIT 1',
      [candidate]
    );

    if (rows.length === 0) {
      return candidate;
    }

    suffix += 1;
    candidate = `${base.slice(0, Math.max(1, 24 - String(suffix).length))}${suffix}`;
  }
};

module.exports = {
  normalizePhone,
  isPhoneLoginInput,
  ensureValidNormalizedPhone,
  buildGeneratedPassword,
  buildPlaceholderEmail,
  buildDisplayNameFromEmail,
  buildUsernameBase,
  generateUniqueUsername,
};
