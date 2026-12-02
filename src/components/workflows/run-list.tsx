import { ConfirmAction } from "@/components/studio/confirm-action";
import { Button } from "@/components/ui/button";
import type { WorkflowLogEntry, WorkflowRunStatus } from "@/db/schema";
import { cancelRunAction } from "@/app/(studio)/app/workflow-actions";
import { formatTimestamp } from "@/lib/format";
import type { RunItem } from "@/lib/workflows/engine";
import { describeStep } from "@/lib/workflows/steps";
import { cn } from "@/lib/utils";

const STATUS: Record<WorkflowRunStatus, { label: string; swatch: string }> = {
  running: { label: "In progress", swatch: "bg-stage-booked" },
  done: { label: "Done", swatch: "bg-stage-delivered" },
  failed: { label: "Stopped with a problem", swatch: "bg-destructive" },
  cancelled: { label: "Stopped", swatch: "bg-stage-proposal" },
};

const OUTCOME: Record<WorkflowLogEntry["outcome"], string> = {
  done: "text-foreground",
  email_sent: "text-foreground",
  skipped: "text-muted-foreground",
  cancelled: "text-muted-foreground",
  failed: "text-destructive",
  email_failed: "text-destructive",
};

/** Runs with their step log: what happened, when, and what's next. */
export function RunList({
  runs,
  timeZone,
  showProject = true,
  emptyText,
}: {
  runs: RunItem[];
  timeZone: string;
  showProject?: boolean;
  emptyText: string;
}) {
  if (runs.length === 0) return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <ul className="divide-y divide-border border-y border-border">
      {runs.map(({ run, workflowName, clientName, projectTitle }) => {
        const status = STATUS[run.status];
        const next = run.status === "running" ? run.steps[run.currentStep] : undefined;
        const emailTrouble = run.log.some((e) => e.outcome === "email_failed");
        return (
          <li key={run.id} className="py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="min-w-0 text-sm">
                <span className="font-medium">{workflowName}</span>
                {showProject && (
                  <span className="text-muted-foreground"> for {projectTitle ?? clientName}</span>
                )}
              </p>
              <span className="inline-flex items-center gap-2 text-xs whitespace-nowrap">
                <span aria-hidden className={cn("inline-block size-2.5", status.swatch)} />
                {status.label}
              </span>
            </div>
            <ol className="mt-2 space-y-1">
              {run.log.map((e, i) => (
                <li key={i} className={cn("flex gap-3 text-xs", OUTCOME[e.outcome])}>
                  <span className="type-data w-28 shrink-0 text-muted-foreground">
                    {formatTimestamp(new Date(e.at), timeZone)}
                  </span>
                  <span className="min-w-0 break-words">{e.detail}</span>
                </li>
              ))}
              {next && (
                <li className="flex gap-3 text-xs text-muted-foreground">
                  <span className="type-data w-28 shrink-0">
                    {run.nextRunAt > new Date() ? formatTimestamp(run.nextRunAt, timeZone) : "Next"}
                  </span>
                  <span>Next: {describeStep(next)}</span>
                </li>
              )}
            </ol>
            {emailTrouble && (
              <p className="mt-2 border-l-2 border-destructive pl-3 text-xs">
                An email in this run wasn&apos;t confirmed as sent. Check your email settings, and
                send the link yourself if needed.
              </p>
            )}
            {run.status === "running" && (
              <div className="mt-2">
                <ConfirmAction
                  trigger={
                    <Button variant="ghost" size="sm">
                      Stop this run
                    </Button>
                  }
                  title="Stop this run?"
                  description="Steps already taken stay done. Nothing else in this run will happen."
                  confirmLabel="Stop run"
                  pendingLabel="Stopping…"
                  destructive
                  action={cancelRunAction.bind(null, run.id)}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
