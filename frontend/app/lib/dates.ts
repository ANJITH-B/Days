import type { DateKey } from "./models";

/* All dates are UTC calendar days ("YYYY-MM-DD"), matching the API. */

const DAY_MS = 86_400_000;

export function toDateKey(date: Date): DateKey {
  return date.toISOString().slice(0, 10);
}

/** The calendar date of an ISO timestamp in `timeZone`, e.g. a `created_at` in the user's timezone. */
export function dateKeyIn(timestamp: string, timeZone: string): DateKey {
  // en-CA formats as YYYY-MM-DD.
  return new Date(timestamp).toLocaleDateString("en-CA", { timeZone });
}

/** Today in UTC. In loaders, prefer the profile's `today`, which is in the user's timezone. */
export function today(): DateKey {
  return toDateKey(new Date());
}

export function parseDateKey(key: DateKey): Date {
  return new Date(`${key}T00:00:00Z`);
}

export function isDateKey(value: unknown): value is DateKey {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    toDateKey(parseDateKey(value)) === value
  );
}

export function addDays(key: DateKey, days: number): DateKey {
  const date = parseDateKey(key);
  date.setUTCDate(date.getUTCDate() + days);
  return toDateKey(date);
}

export function daysBetween(from: DateKey, to: DateKey): number {
  return Math.round((parseDateKey(to).getTime() - parseDateKey(from).getTime()) / DAY_MS);
}

/** Monday-first week containing `key`. */
export function weekOf(key: DateKey): DateKey[] {
  const offset = (parseDateKey(key).getUTCDay() + 6) % 7;
  const monday = addDays(key, -offset);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

function format(key: DateKey, options: Intl.DateTimeFormatOptions): string {
  return parseDateKey(key).toLocaleDateString("en-US", { timeZone: "UTC", ...options });
}

/** "Today", "Yesterday", "Tomorrow", or e.g. "Monday". */
export function relativeDayName(key: DateKey, now: DateKey = today()): string {
  const diff = daysBetween(now, key);
  if (diff === 0) return "Today";
  if (diff === -1) return "Yesterday";
  if (diff === 1) return "Tomorrow";
  return format(key, { weekday: "long" });
}

export const formatLongDate = (key: DateKey) => format(key, { month: "long", day: "numeric" });
export const formatShortDate = (key: DateKey) => format(key, { month: "short", day: "numeric" });
export const formatWeekday = (key: DateKey) => format(key, { weekday: "short" });
export const formatDayOfMonth = (key: DateKey) => format(key, { day: "numeric" });
