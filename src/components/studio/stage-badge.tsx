import type { ProjectStage } from "@/db/schema";
import { STAGE_LABELS } from "@/lib/crm/stages";
import { cn } from "@/lib/utils";

export const STAGE_DOT: Record<ProjectStage, string> = {
  inquiry: "bg-stage-inquiry",
  proposal: "bg-stage-proposal",
  booked: "bg-stage-booked",
  delivered: "bg-stage-delivered",
  archived: "bg-stage-archived",
};

export function StageDot({ stage, className }: { stage: ProjectStage; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 rounded-full", STAGE_DOT[stage], className)}
    />
  );
}

export function StageBadge({ stage }: { stage: ProjectStage }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-foreground">
      <StageDot stage={stage} />
      {STAGE_LABELS[stage]}
    </span>
  );
}
