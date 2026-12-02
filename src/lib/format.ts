/** Formats a plain YYYY-MM-DD date without shifting it across time zones. */
export function formatEventDate(value: string | null, style: "long" | "short" = "long"): string {
  if (!value) return "No date yet";
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d!));
  return new Intl.DateTimeFormat("en", {
    timeZone: "UTC",
    weekday: style === "long" ? "short" : undefined,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** A timestamp in the studio's time zone: time only for today, no year for this year. */
export function formatTimestamp(value: Date, timeZone: string, now = new Date()): string {
  const time = new Intl.DateTimeFormat("en", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
  if (todayIn(timeZone, value) === todayIn(timeZone, now)) return `Today, ${time}`;
  const sameYear = todayIn(timeZone, value).slice(0, 4) === todayIn(timeZone, now).slice(0, 4);
  const day = new Intl.DateTimeFormat("en", {
    timeZone,
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
  }).format(value);
  return `${day}, ${time}`;
}

/** Today's date (YYYY-MM-DD) in the given time zone. */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Month, day and weekday of a plain YYYY-MM-DD date, for date tiles. */
export function eventDateParts(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d!));
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en", { timeZone: "UTC", ...options }).format(date);
  return {
    month: part({ month: "short" }),
    day: String(d),
    weekday: part({ weekday: "short" }),
    year: String(y),
  };
}

/** "Good morning" etc. for the studio's local time. */
export function greeting(timeZone: string, now = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone, hour: "numeric", hourCycle: "h23" }).format(now),
  );
  if (hour < 5) return "Working late";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function longToday(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
}

/** One or two initials for an avatar. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}
