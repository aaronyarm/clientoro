import type { ProjectStage } from "@/db/schema";
import { STAGE_LABELS } from "@/lib/crm/stages";

export const STAGE_STYLES: Record<ProjectStage, string> = {
  inquiry: "bg-amber-50 text-amber-800 ring-amber-200",
  proposal: "bg-violet-50 text-violet-800 ring-violet-200",
  booked: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  delivered: "bg-sky-50 text-sky-800 ring-sky-200",
  archived: "bg-stone-100 text-stone-600 ring-stone-200",
};

export function StageBadge({ stage }: { stage: ProjectStage }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STAGE_STYLES[stage]}`}
    >
      {STAGE_LABELS[stage]}
    </span>
  );
}
