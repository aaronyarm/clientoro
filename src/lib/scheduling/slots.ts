import { TZDate } from "@date-fns/tz";
import type { WeeklyHours } from "@/db/schema";

/**
 * Booking slots. Working hours are wall-clock times in the link's time zone;
 * slots are returned as UTC instants. Pure: no database, no clock.
 */

export type Busy = {
  start: Date;
  end: Date;
  /** The time kept free around it. Equal to start/end for calendar events. */
  blockedFrom: Date;
  blockedUntil: Date;
};

export type SlotRules = {
  durationMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
  minNoticeHours: number;
  maxDaysAhead: number;
  timezone: string;
  hours: WeeklyHours;
};

export type SlotDay = { date: string; slots: Date[] };

const MINUTE = 60_000;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function stepMinutes(durationMinutes: number): number {
  return durationMinutes <= 15 ? 15 : 30;
}

export function parseTime(value: string): number | null {
  const m = TIME.exec(value);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** A calendar event or meeting as a busy interval with no extra buffer. */
export function plainBusy(start: Date, end: Date): Busy {
  return { start, end, blockedFrom: start, blockedUntil: end };
}

/** The interval a booking at `start` occupies, with the link's buffers. */
export function blockFor(rules: SlotRules, start: Date): Busy {
  const end = new Date(start.getTime() + rules.durationMinutes * MINUTE);
  return {
    start,
    end,
    blockedFrom: new Date(start.getTime() - rules.bufferBeforeMinutes * MINUTE),
    blockedUntil: new Date(end.getTime() + rules.bufferAfterMinutes * MINUTE),
  };
}

const overlaps = (a0: Date, a1: Date, b0: Date, b1: Date) => a0 < b1 && b0 < a1;

/**
 * Two bookings clash when either one's buffered time overlaps the other's
 * meeting. Buffers don't stack: two 15-minute buffers need 15 minutes between
 * meetings, not 30.
 */
export function clashes(a: Busy, b: Busy): boolean {
  return (
    overlaps(a.blockedFrom, a.blockedUntil, b.start, b.end) ||
    overlaps(a.start, a.end, b.blockedFrom, b.blockedUntil)
  );
}

/** The calendar date (YYYY-MM-DD) in a time zone. */
export function dateIn(timeZone: string, instant: Date): string {
  const d = new TZDate(instant.getTime(), timeZone);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The instant of a wall-clock time in a zone, or null when that time doesn't
 * exist (the hour skipped when clocks go forward).
 */
export function zonedInstant(date: string, minutes: number, timeZone: string): Date | null {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const h = Math.floor(minutes / 60);
  const min = minutes % 60;
  const zoned = new TZDate(y, m - 1, d, h, min, timeZone);
  if (zoned.getHours() !== h || zoned.getMinutes() !== min || zoned.getDate() !== d) return null;
  return new Date(zoned.getTime());
}

/** The window of days a client can see, for fetching busy times. */
export function slotWindow(rules: SlotRules, now: Date): { from: Date; to: Date } {
  return {
    from: new Date(now.getTime() + rules.minNoticeHours * 60 * MINUTE),
    to: new Date(now.getTime() + (rules.maxDaysAhead + 1) * 24 * 60 * MINUTE),
  };
}

/** Open slots by day, from today (in the link's zone) for `maxDaysAhead` days. */
export function computeSlots(rules: SlotRules, now: Date, busy: Busy[]): SlotDay[] {
  const earliest = new Date(now.getTime() + rules.minNoticeHours * 60 * MINUTE);
  const step = stepMinutes(rules.durationMinutes);
  const today = dateIn(rules.timezone, now);
  const days: SlotDay[] = [];
  for (let i = 0; i < rules.maxDaysAhead; i++) {
    const date = addDays(today, i);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const slots: Date[] = [];
    for (const window of rules.hours.filter((h) => h.day === weekday)) {
      const open = parseTime(window.start);
      const close = parseTime(window.end);
      if (open === null || close === null) continue;
      for (let t = open; t + rules.durationMinutes <= close; t += step) {
        const start = zonedInstant(date, t, rules.timezone);
        if (!start || start < earliest) continue;
        const block = blockFor(rules, start);
        if (busy.some((b) => clashes(block, b))) continue;
        slots.push(start);
      }
    }
    slots.sort((a, b) => a.getTime() - b.getTime());
    if (slots.length) days.push({ date, slots });
  }
  return days;
}

/** Whether `start` is one of the offered slots. The server never trusts a posted time. */
export function isOpenSlot(rules: SlotRules, now: Date, busy: Busy[], start: Date): boolean {
  const date = dateIn(rules.timezone, start);
  const day = computeSlots(rules, now, busy).find((d) => d.date === date);
  return Boolean(day?.slots.some((s) => s.getTime() === start.getTime()));
}

export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function defaultHours(): WeeklyHours {
  return [1, 2, 3, 4, 5].map((day) => ({ day, start: "09:00", end: "17:00" }));
}
