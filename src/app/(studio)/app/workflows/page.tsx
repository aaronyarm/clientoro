import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createWorkflowAction, setWorkflowEnabledAction } from "../workflow-actions";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { EnabledToggle } from "@/components/workflows/enabled-toggle";
import { RunList } from "@/components/workflows/run-list";
import { getDb } from "@/db/client";
import { listForms } from "@/lib/forms/forms";
import { listPackages } from "@/lib/docs/packages";
import { requireStudioContext } from "@/lib/session";
import { listRuns } from "@/lib/workflows/engine";
import { describeStep, TRIGGER_LABELS } from "@/lib/workflows/steps";
import { ensureDefaultWorkflows, listWorkflows } from "@/lib/workflows/workflows";

export const metadata: Metadata = { title: "Workflows" };

export default function WorkflowsPage() {
  return (
    <Suspense fallback={<LoadingText />}>
      <Workflows />
    </Suspense>
  );
}

async function Workflows() {
  const { workspace } = await requireStudioContext();
  const db = getDb();
  await ensureDefaultWorkflows(db, workspace.id);
  const [list, runs, pkgs, forms] = await Promise.all([
    listWorkflows(db, workspace.id),
    listRuns(db, workspace.id, { limit: 20 }),
    listPackages(db, workspace.id),
    listForms(db, workspace.id),
  ]);
  const names = {
    packages: new Map(pkgs.map((p) => [p.id, p.name])),
    forms: new Map(forms.map((f) => [f.id, f.name])),
  };

  return (
    <>
      <PageHeader
        title="Workflows"
        description="Steps that run on their own when something happens: an inquiry arrives, a contract is signed, a payment lands. Each runs in order, one step after another."
        actions={
          <form action={createWorkflowAction}>
            <Button type="submit" size="lg">
              <Plus data-icon="inline-start" />
              New workflow
            </Button>
          </form>
        }
      />
      <div className="space-y-14">
        <Section title="Your workflows">
          <ul className="divide-y divide-border border-y border-border">
            {list.map((wf) => (
              <li
                key={wf.id}
                className="grid gap-x-6 gap-y-3 py-4 sm:grid-cols-[1fr_auto] sm:items-start"
              >
                <div className="min-w-0">
                  <Link
                    href={`/app/workflows/${wf.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {wf.name}
                  </Link>
                  <p className="mt-1 text-sm text-muted-foreground">
                    When {TRIGGER_LABELS[wf.trigger].toLowerCase()}
                  </p>
                  {wf.steps.length > 0 ? (
                    <ol className="mt-2 space-y-0.5 text-sm">
                      {wf.steps.map((step, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="type-data w-5 shrink-0 text-xs leading-5 text-muted-foreground">
                            {i + 1}
                          </span>
                          {describeStep(step, names)}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">No steps yet.</p>
                  )}
                </div>
                <EnabledToggle
                  name={wf.name}
                  enabled={wf.enabled}
                  action={setWorkflowEnabledAction.bind(null, wf.id, !wf.enabled)}
                />
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Recent runs">
          <RunList
            runs={runs}
            timeZone={workspace.timezone}
            emptyText="Nothing has run yet. Runs appear here a minute or so after their trigger."
          />
        </Section>
      </div>
    </>
  );
}
