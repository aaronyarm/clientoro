import { ArrowDown, ArrowUp, Trash2, X } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  addStepAction,
  deleteWorkflowAction,
  moveStepAction,
  removeStepAction,
  replaceStepAction,
  setWorkflowEnabledAction,
  updateWorkflowAction,
} from "../../workflow-actions";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { EnabledToggle } from "@/components/workflows/enabled-toggle";
import { RunList } from "@/components/workflows/run-list";
import { StepForm } from "@/components/workflows/step-form";
import { getDb } from "@/db/client";
import { WORKFLOW_TRIGGERS } from "@/db/schema";
import { listPackages } from "@/lib/docs/packages";
import { listForms } from "@/lib/forms/forms";
import { requireStudioContext } from "@/lib/session";
import { listRuns } from "@/lib/workflows/engine";
import { describeStep, MAX_STEPS, TRIGGER_LABELS } from "@/lib/workflows/steps";
import { getWorkflow } from "@/lib/workflows/workflows";

export const metadata: Metadata = { title: "Workflow" };

export default function WorkflowPage({ params }: PageProps<"/app/workflows/[workflowId]">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <WorkflowEditor params={params} />
    </Suspense>
  );
}

async function WorkflowEditor({
  params,
}: {
  params: PageProps<"/app/workflows/[workflowId]">["params"];
}) {
  const { workspace } = await requireStudioContext();
  const { workflowId } = await params;
  const db = getDb();
  const wf = await getWorkflow(db, workspace.id, workflowId);
  if (!wf) notFound();
  const [pkgs, forms, runs] = await Promise.all([
    listPackages(db, workspace.id),
    listForms(db, workspace.id),
    listRuns(db, workspace.id, { workflowId: wf.id, limit: 20 }),
  ]);
  const packages = pkgs.map((p) => ({ id: p.id, name: p.name }));
  const questionnaires = forms
    .filter((f) => f.kind === "questionnaire")
    .map((f) => ({ id: f.id, name: f.name }));
  const names = {
    packages: new Map(packages.map((p) => [p.id, p.name])),
    forms: new Map(forms.map((f) => [f.id, f.name])),
  };

  return (
    <>
      <PageHeader
        back={{ href: "/app/workflows", label: "Workflows" }}
        context={`When ${TRIGGER_LABELS[wf.trigger].toLowerCase()}`}
        title={wf.name}
        actions={
          <>
            <EnabledToggle
              name={wf.name}
              enabled={wf.enabled}
              action={setWorkflowEnabledAction.bind(null, wf.id, !wf.enabled)}
            />
            <ConfirmAction
              trigger={
                <Button variant="ghost">
                  <Trash2 data-icon="inline-start" strokeWidth={1.6} />
                  Delete
                </Button>
              }
              title={`Delete ${wf.name}?`}
              description="Runs in progress stop, and the run history goes with it. Documents and emails already sent stay."
              confirmLabel="Delete"
              pendingLabel="Deleting…"
              destructive
              action={deleteWorkflowAction.bind(null, wf.id)}
            />
          </>
        }
      />
      <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-14">
          <Section title="Steps">
            {wf.steps.length === 0 ? (
              <p className="text-sm text-muted-foreground">No steps yet. Add the first below.</p>
            ) : (
              <ol className="divide-y divide-border border-y border-border">
                {wf.steps.map((step, i) => (
                  <li key={`${i}-${step.type}`} className="py-3">
                    <div className="flex items-start gap-3">
                      <span className="type-data w-6 shrink-0 pt-0.5 text-xs text-muted-foreground">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{describeStep(step, names)}</p>
                        {step.type !== "send_contract" &&
                          step.type !== "send_invoice" &&
                          step.type !== "send_reminder" && (
                            <details className="group mt-1">
                              <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                                Edit
                              </summary>
                              <div className="mt-4 border-l-2 border-border pl-4">
                                <StepForm
                                  idPrefix={`step-${i}`}
                                  action={replaceStepAction.bind(null, wf.id, i)}
                                  packages={packages}
                                  questionnaires={questionnaires}
                                  initial={step}
                                  submitLabel="Save step"
                                />
                              </div>
                            </details>
                          )}
                      </div>
                      <div className="flex shrink-0 gap-0.5">
                        <form action={moveStepAction.bind(null, wf.id, i, -1)}>
                          <Button
                            type="submit"
                            variant="ghost"
                            size="icon-sm"
                            disabled={i === 0}
                            aria-label={`Move step ${i + 1} up`}
                          >
                            <ArrowUp />
                          </Button>
                        </form>
                        <form action={moveStepAction.bind(null, wf.id, i, 1)}>
                          <Button
                            type="submit"
                            variant="ghost"
                            size="icon-sm"
                            disabled={i === wf.steps.length - 1}
                            aria-label={`Move step ${i + 1} down`}
                          >
                            <ArrowDown />
                          </Button>
                        </form>
                        <form action={removeStepAction.bind(null, wf.id, i)}>
                          <Button
                            type="submit"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Remove step ${i + 1}`}
                          >
                            <X />
                          </Button>
                        </form>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Section>
          {wf.steps.length < MAX_STEPS && (
            <Section title="Add a step">
              <StepForm
                idPrefix="new-step"
                action={addStepAction.bind(null, wf.id)}
                packages={packages}
                questionnaires={questionnaires}
                submitLabel="Add step"
              />
            </Section>
          )}
          <Section title="Runs">
            <RunList
              runs={runs}
              timeZone={workspace.timezone}
              emptyText={
                wf.enabled
                  ? "No runs yet. The next time this happens, a run starts within a minute or so."
                  : "Turn the workflow on to start runs. Only things that happen after that start one."
              }
            />
          </Section>
        </div>
        <aside className="space-y-12">
          <Section title="Settings">
            <ActionForm action={updateWorkflowAction.bind(null, wf.id)} className="space-y-5">
              <Field name="name" label="Name" defaultValue={wf.name} required />
              <div>
                <Label htmlFor="trigger" className="mb-2">
                  Starts when
                </Label>
                <select
                  id="trigger"
                  name="trigger"
                  defaultValue={wf.trigger}
                  className="h-10 w-full border border-input bg-card px-3 text-sm"
                >
                  {WORKFLOW_TRIGGERS.map((t) => (
                    <option key={t} value={t}>
                      {TRIGGER_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              <SubmitButton variant="outline" size="default">
                Save
              </SubmitButton>
            </ActionForm>
            <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
              Turning it off stops runs in progress at their next step. Turning it on, or changing
              what starts it, never replays things that already happened.
            </p>
          </Section>
        </aside>
      </div>
    </>
  );
}
