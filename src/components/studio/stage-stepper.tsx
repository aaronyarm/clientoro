import { Archive, ArrowRight, RotateCcw } from "lucide-react";
import { moveStageAction } from "@/app/(studio)/app/actions";
import { Button } from "@/components/ui/button";
import type { ProjectStage } from "@/db/schema";
import { PIPELINE_STAGES, STAGE_LABELS, nextStage } from "@/lib/crm/stages";
import { cn } from "@/lib/utils";
import { STAGE_BG, STAGE_TEXT } from "./stage-badge";

/**
 * The pipeline as a strip of swatches, dawn to dusk. Stages the project has
 * reached take their colour; each stage is a button that moves the project there.
 */
export function StageStepper({ projectId, stage }: { projectId: string; stage: ProjectStage }) {
  const move = moveStageAction.bind(null, projectId);
  const currentIndex = PIPELINE_STAGES.indexOf(stage);
  const next = nextStage(stage);
  const archived = stage === "archived";
  return (
    <form action={move}>
      <ol
        className="grid grid-cols-2 gap-px border border-border bg-border sm:grid-cols-4"
        aria-label="Pipeline stage"
      >
        {PIPELINE_STAGES.map((s, i) => {
          const current = s === stage;
          const reached = currentIndex >= 0 && i <= currentIndex;
          return (
            <li key={s}>
              <button
                type="submit"
                name="stage"
                value={s}
                disabled={current}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex h-24 w-full flex-col justify-between p-3 text-left text-sm transition-colors outline-none focus-visible:outline-2 focus-visible:-outline-offset-4",
                  reached
                    ? cn(STAGE_BG[s], STAGE_TEXT[s])
                    : "bg-card text-muted-foreground hover:bg-muted",
                  archived && "opacity-50",
                )}
              >
                <span className="type-data text-[0.7rem] opacity-80">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className={cn(current && "font-medium")}>
                  {STAGE_LABELS[s]}
                  {current && <span className="sr-only"> (current stage)</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {next ? (
          <Button type="submit" name="stage" value={next} size="lg">
            Move to {STAGE_LABELS[next]}
            <ArrowRight data-icon="inline-end" strokeWidth={1.8} />
          </Button>
        ) : (
          <span className="text-sm text-muted-foreground">
            {archived ? "This project is archived." : "Delivered. Nice work."}
          </span>
        )}
        {archived ? (
          <Button type="submit" name="stage" value="inquiry" variant="ghost">
            <RotateCcw data-icon="inline-start" strokeWidth={1.6} />
            Restore to Inquiry
          </Button>
        ) : (
          <Button
            type="submit"
            name="stage"
            value="archived"
            variant="ghost"
            className="text-muted-foreground"
          >
            <Archive data-icon="inline-start" strokeWidth={1.6} />
            Archive
          </Button>
        )}
      </div>
    </form>
  );
}
