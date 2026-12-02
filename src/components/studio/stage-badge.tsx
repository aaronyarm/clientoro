import type { ProjectStage } from "@/db/schema";
import { STAGE_LABELS } from "@/lib/crm/stages";
import { cn } from "@/lib/utils";

export const STAGE_BG: Record<ProjectStage, string> = {
  inquiry: "bg-stage-inquiry",
  proposal: "bg-stage-proposal",
  booked: "bg-stage-booked",
  delivered: "bg-stage-delivered",
  archived: "bg-stage-archived",
};

/** Text colour that reads on each stage colour. */
export const STAGE_TEXT: Record<ProjectStage, string> = {
  inquiry: "text-indigo",
  proposal: "text-indigo",
  booked: "text-dawn",
  delivered: "text-dawn",
  archived: "text-indigo",
};

/** A small square colour chip, like a swatch on a palette card. */
export function StageSwatch({ stage, className }: { stage: ProjectStage; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2.5 shrink-0 ring-1 ring-indigo/15 ring-inset",
        STAGE_BG[stage],
        className,
      )}
    />
  );
}

export function StageBadge({ stage }: { stage: ProjectStage }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs whitespace-nowrap text-foreground">
      <StageSwatch stage={stage} />
      {STAGE_LABELS[stage]}
    </span>
  );
}
