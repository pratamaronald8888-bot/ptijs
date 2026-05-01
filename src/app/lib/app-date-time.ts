const parseDateTimeParts = (value?: string | null) => {
  const normalized = String(value || "").trim();
  if (!normalized) {
    return null;
  }

  const match = normalized.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d{1,3})?Z?)?$/
  );

  if (!match) {
    return null;
  }

  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
    hour: Number(match[4] || "0"),
    minute: Number(match[5] || "0"),
    second: Number(match[6] || "0"),
  };
};

export const parseAppDateTime = (value?: string | null) => {
  if (!value) {
    return null;
  }

  const normalized = String(value).trim();
  if (!normalized) {
    return null;
  }

  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(normalized)) {
    const zonedDate = new Date(normalized);
    if (!Number.isNaN(zonedDate.getTime())) {
      return zonedDate;
    }
  }

  const parts = parseDateTimeParts(normalized);
  if (parts) {
    return new Date(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
  }

  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed;
};

export const formatAppDateTime = (value?: string | null, fallback = "-") => {
  if (!value) return fallback;
  const parsed = parseAppDateTime(value);
  if (!parsed) return value;

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(parsed);
};

export const formatAppDate = (value?: string | null, fallback = "-") => {
  if (!value) return fallback;
  const parsed = parseAppDateTime(value);
  if (!parsed) return value;

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
  }).format(parsed);
};

export const getAppTimestamp = (value?: string | null) => {
  const parsed = parseAppDateTime(value);
  return parsed ? parsed.getTime() : 0;
};
