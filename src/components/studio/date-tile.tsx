import type { ProjectStage } from "@/db/schema";
import { eventDateParts } from "@/lib/format";
import { cn } from "@/lib/utils";
import { STAGE_BG } from "./stage-badge";

/** A square calendar tile. The top edge carries the project's stage colour. */
export function DateTile({ date, stage }: { date: string | null; stage?: ProjectStage }) {
  const edge = stage ? STAGE_BG[stage] : "bg-border";
  if (!date) {
    return (
      <span className="relative grid size-14 shrink-0 place-items-center border border-border bg-background text-[0.65rem] text-muted-foreground">
        <span aria-hidden className={cn("absolute inset-x-0 top-0 h-[3px]", edge)} />
        No date
      </span>
    );
  }
  const { month, day, weekday, year } = eventDateParts(date);
  return (
    <span className="relative flex size-14 shrink-0 flex-col items-center justify-center border border-border bg-background">
      <span aria-hidden className={cn("absolute inset-x-0 top-0 h-[3px]", edge)} />
      <span className="type-display text-[1.65rem] leading-none">{day}</span>
      <span className="type-data mt-1 text-[0.62rem] text-muted-foreground">
        {month} {year.slice(2)}
      </span>
      <span className="sr-only">{weekday}</span>
    </span>
  );
}
