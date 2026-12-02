"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { listImportDocuments } from "@/lib/import/documents";
import { getStorage } from "@/lib/storage/server";
import { createClient, deleteClient, updateClient } from "@/lib/crm/clients";
import type { FormState } from "@/lib/crm/form-state";
import { addNote, deleteNote } from "@/lib/crm/notes";
import { createInquiry, createProject, moveProjectStage, updateProject } from "@/lib/crm/projects";
import { isProjectStage } from "@/lib/crm/stages";
import {
  clientInputSchema,
  fieldErrors,
  inquiryInputSchema,
  isUuid,
  noteInputSchema,
  projectInputSchema,
  projectUpdateSchema,
} from "@/lib/crm/validation";
import { requireWritableStudio } from "@/lib/session";

// Every action resolves the workspace from the session. Ids from the form are
// only ever looked up inside that workspace.

async function studio() {
  const { user, workspace } = await requireWritableStudio();
  return { db: getDb(), userId: user.id, workspaceId: workspace.id };
}

function entries(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData) if (typeof value === "string") out[key] = value;
  return out;
}

const NOT_FOUND: FormState = { error: "That record no longer exists in this studio." };

export async function createInquiryAction(_: FormState, formData: FormData): Promise<FormState> {
  const { db, userId, workspaceId } = await studio();
  const parsed = inquiryInputSchema.safeParse(entries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { project } = await createInquiry(db, workspaceId, userId, parsed.data);
  redirect(`/app/projects/${project.id}`);
}

export async function createClientAction(_: FormState, formData: FormData): Promise<FormState> {
  const { db, userId, workspaceId } = await studio();
  const parsed = clientInputSchema.safeParse(entries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const client = await createClient(db, workspaceId, userId, parsed.data);
  redirect(`/app/clients/${client.id}`);
}

export async function updateClientAction(
  clientId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, userId, workspaceId } = await studio();
  const parsed = clientInputSchema.safeParse(entries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const client = await updateClient(db, workspaceId, userId, clientId, parsed.data);
  if (!client) return NOT_FOUND;
  redirect(`/app/clients/${client.id}`);
}

export async function deleteClientAction(clientId: string): Promise<FormState> {
  const { db, workspaceId } = await studio();
  // Imported PDFs go with the client: note their stored files before the rows cascade away.
  const docs = await listImportDocuments(db, workspaceId, clientId);
  const result = await deleteClient(db, workspaceId, clientId);
  if (result === "deleted") {
    const storage = getStorage();
    for (const { document } of docs) await storage.delete(document.storageKey);
  }
  if (result === "has_projects") {
    return { error: "This client has projects, so they can't be deleted. Archive the projects." };
  }
  if (result === "not_found") return NOT_FOUND;
  redirect("/app/clients");
}

export async function createProjectAction(
  clientId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, userId, workspaceId } = await studio();
  const parsed = projectInputSchema.safeParse(entries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const project = await createProject(db, workspaceId, userId, clientId, parsed.data);
  if (!project) return NOT_FOUND;
  redirect(`/app/projects/${project.id}`);
}

export async function updateProjectAction(
  projectId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, userId, workspaceId } = await studio();
  const parsed = projectUpdateSchema.safeParse(entries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const project = await updateProject(db, workspaceId, userId, projectId, parsed.data);
  if (!project) return NOT_FOUND;
  redirect(`/app/projects/${project.id}`);
}

/** Used by stage buttons and the pipeline board. Reads `stage` from the form. */
export async function moveStageAction(projectId: string, formData: FormData): Promise<void> {
  const { db, userId, workspaceId } = await studio();
  const stage = formData.get("stage");
  if (!isUuid(projectId) || !isProjectStage(stage)) return;
  await moveProjectStage(db, workspaceId, userId, projectId, stage);
  refresh();
}

export async function addNoteAction(
  target: { clientId: string; projectId?: string },
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, userId, workspaceId } = await studio();
  const parsed = noteInputSchema.safeParse(entries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const note = await addNote(db, workspaceId, userId, target, parsed.data.body);
  if (!note) return NOT_FOUND;
  refresh();
  return null;
}

export async function deleteNoteAction(noteId: string): Promise<void> {
  const { db, workspaceId } = await studio();
  await deleteNote(db, workspaceId, noteId);
  refresh();
}
