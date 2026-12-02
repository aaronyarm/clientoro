import { Archive, ArrowRight, Check, RotateCcw } from "lucide-react";
import { moveStageAction } from "@/app/(studio)/app/actions";
import { Button } from "@/components/ui/button";
import type { ProjectStage } from "@/db/schema";
import { PIPELINE_STAGES, STAGE_LABELS, nextStage } from "@/lib/crm/stages";
import { cn } from "@/lib/utils";

/** The pipeline as a segmented track. Each stage is a button that moves the project there. */
export function StageStepper({ projectId, stage }: { projectId: string; stage: ProjectStage }) {
  const move = moveStageAction.bind(null, projectId);
  const currentIndex = PIPELINE_STAGES.indexOf(stage);
  const next = nextStage(stage);
  const archived = stage === "archived";
  return (
    <form action={move} className="rounded-2xl border border-border bg-card p-2">
      <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" aria-label="Pipeline stage">
        {PIPELINE_STAGES.map((s, i) => {
          const current = s === stage;
          const done = currentIndex >= 0 && i < currentIndex;
          return (
            <li key={s}>
              <button
                type="submit"
                name="stage"
                value={s}
                disabled={current}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  current && "bg-primary text-primary-foreground",
                  done && "bg-accent text-accent-foreground hover:bg-accent/70",
                  !current && !done && "text-muted-foreground hover:bg-muted hover:text-foreground",
                  archived && "opacity-60",
                )}
              >
                <span
                  className={cn(
                    "grid size-5 shrink-0 place-items-center rounded-full text-[0.7rem] tabular-nums",
                    current && "bg-white/20",
                    done && "bg-primary text-primary-foreground",
                    !current && !done && "border border-input",
                  )}
                >
                  {done ? <Check className="size-3" strokeWidth={3} /> : i + 1}
                </span>
                {STAGE_LABELS[s]}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border px-1 pt-2">
        {next ? (
          <Button type="submit" name="stage" value={next}>
            Move to {STAGE_LABELS[next]}
            <ArrowRight data-icon="inline-end" />
          </Button>
        ) : (
          <span className="px-2 text-sm text-muted-foreground">
            {archived ? "This project is archived." : "Delivered. Nice work."}
          </span>
        )}
        {archived ? (
          <Button type="submit" name="stage" value="inquiry" variant="ghost">
            <RotateCcw data-icon="inline-start" />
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
            <Archive data-icon="inline-start" />
            Archive
          </Button>
        )}
      </div>
    </form>
  );
}
