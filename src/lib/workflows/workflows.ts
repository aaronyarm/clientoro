import { and, asc, eq, isNull } from "drizzle-orm";
import {
  forms,
  packages,
  workflows,
  workspaces,
  type WorkflowStep,
  type WorkflowTrigger,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { isUuid } from "@/lib/crm/validation";
import { DEFAULT_WORKFLOWS, MAX_STEPS, parseSteps } from "./steps";

type Result<T = null> = { ok: true; value: T } | { ok: false; error: string };

/** Creates the built-in workflows a studio doesn't have yet. Safe to call any number of times. */
export async function ensureDefaultWorkflows(db: AnyDb, workspaceId: string, now = new Date()) {
  await db
    .insert(workflows)
    .values(
      DEFAULT_WORKFLOWS.map((d) => ({
        workspaceId,
        templateKey: d.templateKey,
        name: d.name,
        trigger: d.trigger,
        steps: d.steps,
        enabled: d.enabled,
        enabledAt: d.enabled ? now : null,
      })),
    )
    .onConflictDoNothing();
}

/** For the worker: every workspace gets its defaults, not only those whose owners opened the page. */
export async function ensureDefaultsEverywhere(db: AnyDb, now = new Date()) {
  const missing = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .leftJoin(
      workflows,
      and(eq(workflows.workspaceId, workspaces.id), eq(workflows.templateKey, "invoice-reminder")),
    )
    .where(isNull(workflows.id))
    .limit(500);
  for (const ws of missing) await ensureDefaultWorkflows(db, ws.id, now);
  return missing.length;
}

export async function listWorkflows(db: AnyDb, workspaceId: string) {
  const rows = await db
    .select()
    .from(workflows)
    .where(eq(workflows.workspaceId, workspaceId))
    .orderBy(asc(workflows.createdAt), asc(workflows.name));
  return rows.map((w) => ({ ...w, steps: parseSteps(w.steps) }));
}

export async function getWorkflow(db: AnyDb, workspaceId: string, workflowId: string) {
  if (!isUuid(workflowId)) return null;
  const [row] = await db
    .select()
    .from(workflows)
    .where(and(eq(workflows.workspaceId, workspaceId), eq(workflows.id, workflowId)));
  return row ? { ...row, steps: parseSteps(row.steps) } : null;
}

/** Package and form ids live in JSON, outside the database's foreign keys: check them here. */
export async function checkStepRefs(
  db: AnyDb,
  workspaceId: string,
  step: WorkflowStep,
): Promise<string | null> {
  if (step.type === "send_proposal" && step.packageId) {
    const [pkg] = await db
      .select({ id: packages.id })
      .from(packages)
      .where(and(eq(packages.workspaceId, workspaceId), eq(packages.id, step.packageId)));
    if (!pkg) return "That package no longer exists.";
  }
  if (step.type === "send_questionnaire" && step.formId) {
    const [form] = await db
      .select({ id: forms.id, archivedAt: forms.archivedAt })
      .from(forms)
      .where(
        and(
          eq(forms.workspaceId, workspaceId),
          eq(forms.id, step.formId),
          eq(forms.kind, "questionnaire"),
        ),
      );
    if (!form || form.archivedAt) return "That questionnaire no longer exists.";
  }
  return null;
}

export async function createWorkflow(db: AnyDb, workspaceId: string) {
  const [row] = await db
    .insert(workflows)
    .values({ workspaceId, name: "New workflow", trigger: "inquiry_received", steps: [] })
    .returning();
  return row!;
}

async function saveSteps(
  db: AnyDb,
  workspaceId: string,
  workflowId: string,
  steps: WorkflowStep[],
) {
  await db
    .update(workflows)
    .set({ steps, updatedAt: new Date() })
    .where(and(eq(workflows.workspaceId, workspaceId), eq(workflows.id, workflowId)));
}

export async function updateWorkflowDetails(
  db: AnyDb,
  workspaceId: string,
  workflowId: string,
  input: { name: string; trigger: WorkflowTrigger },
  now = new Date(),
): Promise<Result> {
  const current = await getWorkflow(db, workspaceId, workflowId);
  if (!current) return { ok: false, error: "Workflow not found." };
  const triggerChanged = current.trigger !== input.trigger;
  await db
    .update(workflows)
    .set({
      name: input.name,
      trigger: input.trigger,
      // A new trigger starts from now, so it never replays older events.
      ...(triggerChanged && current.enabled ? { enabledAt: now } : {}),
      updatedAt: now,
    })
    .where(and(eq(workflows.workspaceId, workspaceId), eq(workflows.id, workflowId)));
  return { ok: true, value: null };
}

/**
 * Turns a workflow on or off. On: only events from now on start runs. Off:
 * runs already in progress stop at their next step (the engine checks).
 */
export async function setWorkflowEnabled(
  db: AnyDb,
  workspaceId: string,
  workflowId: string,
  enabled: boolean,
  now = new Date(),
): Promise<Result> {
  if (enabled !== true && enabled !== false) return { ok: false, error: "Choose on or off." };
  const current = await getWorkflow(db, workspaceId, workflowId);
  if (!current) return { ok: false, error: "Workflow not found." };
  if (enabled) {
    if (current.steps.length === 0) return { ok: false, error: "Add a step first." };
    for (const step of current.steps) {
      if (step.type === "send_proposal" && !step.packageId) {
        return { ok: false, error: "Choose the package for the proposal step first." };
      }
      if (step.type === "send_questionnaire" && !step.formId) {
        return { ok: false, error: "Choose the questionnaire for that step first." };
      }
      const problem = await checkStepRefs(db, workspaceId, step);
      if (problem) return { ok: false, error: problem };
    }
  }
  await db
    .update(workflows)
    .set({ enabled, ...(enabled ? { enabledAt: now } : {}), updatedAt: now })
    .where(and(eq(workflows.workspaceId, workspaceId), eq(workflows.id, workflowId)));
  return { ok: true, value: null };
}

export async function addStep(
  db: AnyDb,
  workspaceId: string,
  workflowId: string,
  step: WorkflowStep,
): Promise<Result> {
  const current = await getWorkflow(db, workspaceId, workflowId);
  if (!current) return { ok: false, error: "Workflow not found." };
  if (current.steps.length >= MAX_STEPS) return { ok: false, error: `At most ${MAX_STEPS} steps.` };
  const problem = await checkStepRefs(db, workspaceId, step);
  if (problem) return { ok: false, error: problem };
  await saveSteps(db, workspaceId, workflowId, [...current.steps, step]);
  return { ok: true, value: null };
}

/** Bound action arguments come back from the browser: check the values, not just their types. */
const stepAt = (steps: readonly WorkflowStep[], index: unknown): index is number =>
  Number.isInteger(index) && (index as number) >= 0 && (index as number) < steps.length;

export async function replaceStep(
  db: AnyDb,
  workspaceId: string,
  workflowId: string,
  index: number,
  step: WorkflowStep,
): Promise<Result> {
  const current = await getWorkflow(db, workspaceId, workflowId);
  if (!current || !stepAt(current.steps, index)) return { ok: false, error: "Step not found." };
  const problem = await checkStepRefs(db, workspaceId, step);
  if (problem) return { ok: false, error: problem };
  const steps = [...current.steps];
  steps[index] = step;
  await saveSteps(db, workspaceId, workflowId, steps);
  return { ok: true, value: null };
}

export async function moveStep(
  db: AnyDb,
  workspaceId: string,
  workflowId: string,
  index: number,
  direction: -1 | 1,
) {
  const current = await getWorkflow(db, workspaceId, workflowId);
  if (!current || (direction !== -1 && direction !== 1) || !stepAt(current.steps, index)) return;
  const target = index + direction;
  if (!stepAt(current.steps, target)) return;
  const steps = [...current.steps];
  [steps[index], steps[target]] = [steps[target]!, steps[index]!];
  await saveSteps(db, workspaceId, workflowId, steps);
}

export async function removeStep(
  db: AnyDb,
  workspaceId: string,
  workflowId: string,
  index: number,
) {
  const current = await getWorkflow(db, workspaceId, workflowId);
  if (!current || !stepAt(current.steps, index)) return;
  const steps = current.steps.filter((_, i) => i !== index);
  await db
    .update(workflows)
    .set({
      steps,
      // An empty workflow can't stay on.
      ...(steps.length === 0 ? { enabled: false } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(workflows.workspaceId, workspaceId), eq(workflows.id, workflowId)));
}

/** Deletes a workflow and its run history. */
export async function deleteWorkflow(db: AnyDb, workspaceId: string, workflowId: string) {
  if (!isUuid(workflowId)) return false;
  const rows = await db
    .delete(workflows)
    .where(and(eq(workflows.workspaceId, workspaceId), eq(workflows.id, workflowId)))
    .returning({ id: workflows.id });
  return rows.length > 0;
}
