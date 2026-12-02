import { eventDateParts } from "@/lib/format";

/** A small calendar tile for an event date. */
export function DateTile({ date }: { date: string | null }) {
  if (!date) {
    return (
      <span className="grid size-14 shrink-0 place-items-center rounded-xl border border-dashed border-input text-[0.7rem] text-muted-foreground">
        No date
      </span>
    );
  }
  const { month, day, weekday } = eventDateParts(date);
  return (
    <span className="flex size-14 shrink-0 flex-col items-center justify-center rounded-xl bg-accent text-accent-foreground">
      <span className="text-[0.65rem] font-semibold">{month}</span>
      <span className="type-display text-[1.6rem] leading-none">{day}</span>
      <span className="sr-only">{weekday}</span>
    </span>
  );
}
