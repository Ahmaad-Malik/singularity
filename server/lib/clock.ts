const DEFAULT_CLINIC_TODAY = "2026-12-15";
const DEFAULT_CLINIC_TIMEZONE = "Asia/Karachi";
const KARACHI_OFFSET_SUFFIX = "+05:00";
const KARACHI_OFFSET_MS = 5 * 60 * 60 * 1000;

const WEEKDAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const SHORT_WEEKDAY_NAMES = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const SHORT_MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function getClinicToday(): string {
  const envVal = process.env.CLINIC_TODAY?.trim();
  if (envVal && /^\d{4}-\d{2}-\d{2}$/.test(envVal)) {
    return envVal;
  }
  return DEFAULT_CLINIC_TODAY;
}

export function getClinicTimezone(): string {
  return process.env.CLINIC_TIMEZONE?.trim() || DEFAULT_CLINIC_TIMEZONE;
}

export function getClinicNowIso(): string {
  return `${getClinicToday()}T09:00:00${KARACHI_OFFSET_SUFFIX}`;
}

function parseYmdParts(dateStr: string): {
  year: number;
  month: number;
  day: number;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid YYYY-MM-DD date: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Calendar date does not exist: ${dateStr}`);
  }
  return { year, month, day };
}

/**
 * Returns ISO weekday 1 (Monday) through 7 (Sunday) for a YYYY-MM-DD date.
 */
export function getIsoWeekday(dateStr: string): number {
  const { year, month, day } = parseYmdParts(dateStr);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay;
}

export function getWeekdayName(isoWeekday: number): string {
  return WEEKDAY_NAMES[isoWeekday - 1] ?? "Unknown";
}

export function getShortWeekdayName(isoWeekday: number): string {
  return SHORT_WEEKDAY_NAMES[isoWeekday - 1] ?? "Unk";
}

export function addDays(dateStr: string, delta: number): string {
  const { year, month, day } = parseYmdParts(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + delta));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildKarachiIso(dateStr: string, timeHHMM: string): string {
  parseYmdParts(dateStr);
  if (!/^\d{2}:\d{2}$/.test(timeHHMM)) {
    throw new Error(`Invalid HH:MM time: ${timeHHMM}`);
  }
  return `${dateStr}T${timeHHMM}:00${KARACHI_OFFSET_SUFFIX}`;
}

export function addMinutesToIso(isoStr: string, minutes: number): string {
  const ms = Date.parse(isoStr);
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid ISO timestamp: ${isoStr}`);
  }
  return toKarachiIso(new Date(ms + minutes * 60 * 1000));
}

export function toKarachiIso(input: Date | string): string {
  const ms = typeof input === "string" ? Date.parse(input) : input.getTime();
  if (Number.isNaN(ms)) {
    throw new Error(`Invalid timestamp: ${String(input)}`);
  }
  const shifted = new Date(ms + KARACHI_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  const ss = String(shifted.getUTCSeconds()).padStart(2, "0");
  return `${y}-${m}-${d}T${hh}:${mm}:${ss}${KARACHI_OFFSET_SUFFIX}`;
}

export function extractKarachiDateAndTime(isoOrDate: Date | string): {
  date: string;
  time: string;
  iso: string;
} {
  const iso = toKarachiIso(isoOrDate);
  return {
    date: iso.slice(0, 10),
    time: iso.slice(11, 16),
    iso,
  };
}

/**
 * Formats YYYY-MM-DD or ISO timestamp as "Friday 18 December 2026".
 */
export function formatFullDate(dateOrIso: Date | string): string {
  const dateStr =
    typeof dateOrIso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateOrIso.trim())
      ? dateOrIso.trim()
      : extractKarachiDateAndTime(dateOrIso).date;
  const { year, month, day } = parseYmdParts(dateStr);
  const weekday = getWeekdayName(getIsoWeekday(dateStr));
  const monthName = MONTH_NAMES[month - 1];
  return `${weekday} ${day} ${monthName} ${year}`;
}

/**
 * Formats ISO timestamp as "Friday 18 December 2026 at 11:00".
 */
export function formatFullDateTime(isoOrDate: Date | string): string {
  const { date, time } = extractKarachiDateAndTime(isoOrDate);
  return `${formatFullDate(date)} at ${time}`;
}

/**
 * Formats ISO timestamp as "Thu 17 Dec 11:00".
 */
export function formatShortDateTime(isoOrDate: Date | string): string {
  const { date, time } = extractKarachiDateAndTime(isoOrDate);
  const { month, day } = parseYmdParts(date);
  const shortWeekday = getShortWeekdayName(getIsoWeekday(date));
  const shortMonth = SHORT_MONTH_NAMES[month - 1];
  return `${shortWeekday} ${day} ${shortMonth} ${time}`;
}

/**
 * Generates a 14-day relative lookup table anchored to CLINIC_TODAY for the LLM prompt.
 */
export function buildRelativeCalendarTable(days = 14): string {
  const today = getClinicToday();
  const todayWeekday = getIsoWeekday(today);
  const lines: string[] = [];

  for (let offset = 0; offset < days; offset += 1) {
    const dateStr = addDays(today, offset);
    const weekday = getIsoWeekday(dateStr);
    const fullDate = formatFullDate(dateStr);
    const tags: string[] = [];

    if (offset === 0) {
      tags.push("today / aaj");
    } else if (offset === 1) {
      tags.push("tomorrow / kal");
    } else if (offset === 2) {
      tags.push("day after tomorrow / parson");
    }

    if (weekday === 6 || weekday === 7) {
      tags.push("CLINIC CLOSED");
    } else if (offset >= 3) {
      // Annotate "next <Weekday>" when the date falls in the following calendar week
      const daysUntilEndOfThisWeek = 7 - todayWeekday;
      if (offset > daysUntilEndOfThisWeek) {
        tags.push(`next ${getWeekdayName(weekday)}`);
      } else {
        tags.push(`this ${getWeekdayName(weekday)}`);
      }
    }

    const suffix = tags.length > 0 ? ` (${tags.join(", ")})` : "";
    lines.push(`- ${dateStr}: ${fullDate}${suffix}`);
  }

  return lines.join("\n");
}
