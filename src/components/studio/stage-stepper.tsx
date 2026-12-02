import { moveStageAction } from "@/app/(studio)/app/actions";
import type { ProjectStage } from "@/db/schema";
import { PIPELINE_STAGES, STAGE_LABELS, nextStage } from "@/lib/crm/stages";

/** The pipeline as a row of steps; each other step is a button that moves the project. */
export function StageStepper({ projectId, stage }: { projectId: string; stage: ProjectStage }) {
  const move = moveStageAction.bind(null, projectId);
  const currentIndex = PIPELINE_STAGES.indexOf(stage);
  const next = nextStage(stage);
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <form action={move}>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                    current
                      ? "bg-ink font-medium text-paper"
                      : done
                        ? "bg-paper text-ink hover:bg-line/60"
                        : "border border-dashed border-line text-muted hover:border-ink/40 hover:text-ink"
                  }`}
                >
                  <span className="block text-[11px] tracking-wide uppercase opacity-70">
                    Step {i + 1}
                  </span>
                  {STAGE_LABELS[s]}
                </button>
              </li>
            );
          })}
        </ol>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          {next ? (
            <button
              type="submit"
              name="stage"
              value={next}
              className="rounded-lg bg-accent px-3.5 py-2 font-medium text-accent-ink hover:bg-accent/90"
            >
              Move to {STAGE_LABELS[next]}
            </button>
          ) : (
            <span className="text-muted">
              {stage === "archived" ? "This project is archived." : "This project is complete."}
            </span>
          )}
          {stage === "archived" ? (
            <button
              type="submit"
              name="stage"
              value="inquiry"
              className="text-muted hover:text-ink"
            >
              Restore to Inquiry
            </button>
          ) : (
            <button
              type="submit"
              name="stage"
              value="archived"
              className="text-muted hover:text-ink"
            >
              Archive project
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
