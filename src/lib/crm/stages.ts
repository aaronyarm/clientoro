import { PROJECT_STAGES, type ProjectStage, type ProjectStatus } from "@/db/schema";

export { PROJECT_STAGES, type ProjectStage };

export const STAGE_LABELS: Record<ProjectStage, string> = {
  inquiry: "Inquiry",
  proposal: "Proposal",
  booked: "Booked",
  delivered: "Delivered",
  archived: "Archived",
};

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  on_hold: "On hold",
  cancelled: "Cancelled",
};

/** The working pipeline, in order. Archived sits outside it. */
export const PIPELINE_STAGES: readonly ProjectStage[] = PROJECT_STAGES.filter(
  (s) => s !== "archived",
);

export function isProjectStage(value: unknown): value is ProjectStage {
  return typeof value === "string" && (PROJECT_STAGES as readonly string[]).includes(value);
}

/**
 * Studios move projects freely: forward when work progresses, back when a
 * client changes their mind, to archived from anywhere and out of it again.
 * The only rejected move is a no-op.
 */
export function canMoveStage(from: ProjectStage, to: ProjectStage): boolean {
  return isProjectStage(from) && isProjectStage(to) && from !== to;
}

/** The stage after this one in the pipeline, or null at the end or when archived. */
export function nextStage(stage: ProjectStage): ProjectStage | null {
  const i = PIPELINE_STAGES.indexOf(stage);
  return i >= 0 && i < PIPELINE_STAGES.length - 1 ? PIPELINE_STAGES[i + 1]! : null;
}
