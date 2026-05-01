export type RoutineType = "weekly" | "monthly_date" | "monthly_weekday";
export type EndTimeMode = "fixed" | "until_finished";

export interface EventScheduleLike {
  date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  category?: string | null;
  is_routine?: boolean | null;
  routine_type?: RoutineType | null;
  day_of_week?: number | string | null;
  week_of_month?: number | string | null;
  day_of_month?: number | string | null;
  end_time_mode?: EndTimeMode | null;
}

const DAY_NAMES = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

const WEEK_LABELS: Record<number, string> = {
  1: "minggu ke-1",
  2: "minggu ke-2",
  3: "minggu ke-3",
  4: "minggu ke-4",
  5: "minggu ke-5",
};

const toNumber = (value?: number | string | null) => {
  if (value === null || typeof value === "undefined" || value === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const normalizeTime = (value?: string | null) => (value ? String(value).slice(0, 5) : null);

export const isRoutineEvent = (event: EventScheduleLike) =>
  Boolean(event.is_routine) || event.category === "routine";

export const formatRoutinePattern = (event: EventScheduleLike) => {
  const routineType = event.routine_type;
  const dayOfWeek = toNumber(event.day_of_week);
  const weekOfMonth = toNumber(event.week_of_month);
  const dayOfMonth = toNumber(event.day_of_month);

  if (routineType === "weekly" && dayOfWeek !== null) {
    return `Setiap ${DAY_NAMES[dayOfWeek] || "hari tertentu"}`;
  }

  if (routineType === "monthly_date" && dayOfMonth !== null) {
    return `Setiap tanggal ${dayOfMonth}`;
  }

  if (routineType === "monthly_weekday" && dayOfWeek !== null && weekOfMonth !== null) {
    return `Setiap ${WEEK_LABELS[weekOfMonth] || `minggu ke-${weekOfMonth}`} ${DAY_NAMES[dayOfWeek] || "hari tertentu"}`;
  }

  return "Jadwal rutin";
};

export const formatEventDateOrRoutine = (event: EventScheduleLike) => {
  if (isRoutineEvent(event)) {
    return formatRoutinePattern(event);
  }

  if (!event.date) {
    return "-";
  }

  const parsed = new Date(event.date);
  if (Number.isNaN(parsed.getTime())) {
    return event.date;
  }

  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Bangkok",
  }).format(parsed);
};

export const formatEventTimeRange = (event: EventScheduleLike) => {
  const start = normalizeTime(event.start_time);
  const end = normalizeTime(event.end_time);
  const endMode = event.end_time_mode === "until_finished" ? "until_finished" : "fixed";

  if (!start && !end && endMode !== "until_finished") {
    return "-";
  }

  if (endMode === "until_finished") {
    return start ? `${start} - selesai` : "Sampai selesai";
  }

  if (!start) {
    return end || "-";
  }

  return end ? `${start} - ${end}` : start;
};
