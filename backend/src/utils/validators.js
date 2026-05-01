/**
 * Input validation utilities
 */

// Validate email format
const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

// Validate password strength
const validatePassword = (password) => {
  const value = String(password || '');

  if (value.length < 8) {
    return {
      valid: false,
      message: 'Password must be at least 8 characters long',
    };
  }

  if (!/[a-z]/.test(value) || !/[0-9]/.test(value)) {
    return {
      valid: false,
      message: 'Password must contain at least one letter and one number',
    };
  }

  return { valid: true };
};

// Validate phone number format (Indonesia)
const validatePhone = (phone) => {
  const raw = String(phone || '').trim();
  if (!raw) {
    return false;
  }

  const sanitized = raw.replace(/[^\d+]/g, '');
  if (!sanitized) {
    return false;
  }

  const withoutPlus = sanitized.startsWith('+') ? sanitized.slice(1) : sanitized;
  return /^(62|0)[0-9]{9,12}$/.test(withoutPlus);
};

// Validate required fields
const validateRequiredFields = (obj, requiredFields) => {
  const missingFields = requiredFields.filter(
    (field) => !obj[field] || obj[field].toString().trim() === ''
  );

  if (missingFields.length > 0) {
    return {
      valid: false,
      message: `Missing required fields: ${missingFields.join(', ')}`,
    };
  }

  return { valid: true };
};

const BIRTH_DATE_MIN_AGE = 5;
const BIRTH_DATE_MAX_AGE = 120;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const parseDateOnly = (value) => {
  if (typeof value !== 'string' || !DATE_ONLY_PATTERN.test(value)) {
    return null;
  }

  const [year, month, day] = value.split('-').map((part) => Number(part));
  const parsedDate = new Date(Date.UTC(year, month - 1, day));

  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() !== month - 1 ||
    parsedDate.getUTCDate() !== day
  ) {
    return null;
  }

  return parsedDate;
};

const getTodayUtcDateOnly = () => {
  const today = new Date();
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
};

const calculateAgeInYears = (birthDate, referenceDate) => {
  let age = referenceDate.getUTCFullYear() - birthDate.getUTCFullYear();
  const hasBirthdayPassed =
    referenceDate.getUTCMonth() > birthDate.getUTCMonth() ||
    (referenceDate.getUTCMonth() === birthDate.getUTCMonth() && referenceDate.getUTCDate() >= birthDate.getUTCDate());

  if (!hasBirthdayPassed) {
    age -= 1;
  }

  return age;
};

const validateBirthDate = (birthDateValue, options = {}) => {
  const {
    required = false,
    minAge = BIRTH_DATE_MIN_AGE,
    maxAge = BIRTH_DATE_MAX_AGE,
  } = options;

  if (birthDateValue === null || typeof birthDateValue === 'undefined' || String(birthDateValue).trim() === '') {
    if (required) {
      return {
        valid: false,
        message: 'Tanggal lahir wajib diisi.',
      };
    }

    return { valid: true, normalized: null };
  }

  const normalizedValue = String(birthDateValue).trim();
  const parsedDate = parseDateOnly(normalizedValue);

  if (!parsedDate) {
    return {
      valid: false,
      message: 'Tanggal lahir tidak valid. Gunakan format tanggal yang benar.',
    };
  }

  const today = getTodayUtcDateOnly();
  if (parsedDate.getTime() > today.getTime()) {
    return {
      valid: false,
      message: 'Tanggal lahir tidak boleh di masa depan.',
    };
  }

  const age = calculateAgeInYears(parsedDate, today);
  if (age < minAge) {
    return {
      valid: false,
      message: `Umur minimal ${minAge} tahun untuk membuat akun member.`,
    };
  }

  if (age > maxAge) {
    return {
      valid: false,
      message: 'Tanggal lahir tidak masuk akal. Mohon periksa kembali.',
    };
  }

  return {
    valid: true,
    normalized: normalizedValue,
  };
};

module.exports = {
  validateEmail,
  validatePassword,
  validatePhone,
  validateRequiredFields,
  validateBirthDate,
};
