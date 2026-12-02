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

/** A timestamp shown in the studio's time zone. */
export function formatTimestamp(value: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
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
