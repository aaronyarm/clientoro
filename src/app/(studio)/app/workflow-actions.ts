"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { WORKFLOW_TRIGGERS } from "@/db/schema";
import type { FormState } from "@/lib/crm/form-state";
import { fieldErrors } from "@/lib/crm/validation";
import { requireWritableStudio } from "@/lib/session";
import { cancelRun } from "@/lib/workflows/engine";
import { stepSchema } from "@/lib/workflows/steps";
import {
  addStep,
  createWorkflow,
  deleteWorkflow,
  moveStep,
  removeStep,
  replaceStep,
  setWorkflowEnabled,
  updateWorkflowDetails,
} from "@/lib/workflows/workflows";

async function studio() {
  const { workspace } = await requireWritableStudio();
  return { db: getDb(), workspaceId: workspace.id };
}

const text = (fd: FormData, name: string) => {
  const v = fd.get(name);
  return typeof v === "string" ? v.trim() : "";
};

/** Reads a step from the step form; only the fields for the chosen type count. */
function stepFrom(fd: FormData) {
  const type = text(fd, "type");
  const raw: Record<string, unknown> = { type };
  if (type === "send_proposal") raw.packageId = text(fd, "packageId") || null;
  if (type === "send_questionnaire") raw.formId = text(fd, "formId") || null;
  if (type === "wait") raw.days = text(fd, "days");
  if (type === "send_email") {
    raw.subject = text(fd, "subject");
    raw.body = text(fd, "body");
  }
  return stepSchema.safeParse(raw);
}

export async function createWorkflowAction() {
  const { db, workspaceId } = await studio();
  const wf = await createWorkflow(db, workspaceId);
  redirect(`/app/workflows/${wf.id}`);
}

const detailsSchema = z.object({
  name: z.string().trim().min(1, "Give it a name.").max(120),
  trigger: z.enum(WORKFLOW_TRIGGERS),
});

export async function updateWorkflowAction(
  workflowId: string,
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const parsed = detailsSchema.safeParse({ name: text(fd, "name"), trigger: text(fd, "trigger") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const result = await updateWorkflowDetails(db, workspaceId, workflowId, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

export async function setWorkflowEnabledAction(
  workflowId: string,
  enabled: boolean,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const result = await setWorkflowEnabled(db, workspaceId, workflowId, enabled);
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

export async function addStepAction(
  workflowId: string,
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const parsed = stepFrom(fd);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const result = await addStep(db, workspaceId, workflowId, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

export async function replaceStepAction(
  workflowId: string,
  index: number,
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const parsed = stepFrom(fd);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const result = await replaceStep(db, workspaceId, workflowId, index, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

export async function moveStepAction(workflowId: string, index: number, direction: -1 | 1) {
  const { db, workspaceId } = await studio();
  await moveStep(db, workspaceId, workflowId, index, direction);
  refresh();
}

export async function removeStepAction(workflowId: string, index: number) {
  const { db, workspaceId } = await studio();
  await removeStep(db, workspaceId, workflowId, index);
  refresh();
}

export async function deleteWorkflowAction(workflowId: string): Promise<FormState> {
  const { db, workspaceId } = await studio();
  await deleteWorkflow(db, workspaceId, workflowId);
  redirect("/app/workflows");
}

export async function cancelRunAction(runId: string): Promise<FormState> {
  const { db, workspaceId } = await studio();
  if (!(await cancelRun(db, workspaceId, runId))) return { error: "That run already finished." };
  refresh();
  return null;
}
