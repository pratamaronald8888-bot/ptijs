export const formatSessionTypeLabel = (value?: string | null) => {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if (!normalized) {
    return "-";
  }

  const sessionTypeLabels: Record<string, string> = {
    worship: "Kebaktian",
    kebaktian: "Kebaktian",
    dharma_talk: "Dharma Talk",
    special_event: "Acara Khusus",
    holiday: "Libur",
    libur: "Libur",
  };

  if (sessionTypeLabels[normalized]) {
    return sessionTypeLabels[normalized];
  }

  return normalized
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
};

export const normalizeAttendanceSessionTypeInput = (value?: string | null) => {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if (normalized === "worship") {
    return "kebaktian";
  }

  if (normalized === "holiday") {
    return "libur";
  }

  return normalized;
};

export const formatGalleryCategoryLabel = (value?: string | null) => {
  const normalized = String(value || "").trim().toLowerCase();

  if (normalized === "worship") {
    return "Kebaktian";
  }

  if (normalized === "special_event") {
    return "Acara Khusus";
  }

  return normalized
    ? normalized
        .split("_")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ")
    : "General";
};
