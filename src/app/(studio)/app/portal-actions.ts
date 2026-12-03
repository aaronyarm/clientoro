"use server";

import { refresh } from "next/cache";
import { getDb } from "@/db/client";
import { portalLinkEmail, studioMessageEmail } from "@/emails/portal";
import type { FormState } from "@/lib/crm/form-state";
import { getProject } from "@/lib/crm/projects";
import { getMailer } from "@/lib/email/server";
import { issuePortalLink, portalIsOn, revokePortalAccess } from "@/lib/portal/access";
import { MAX_FILE_BYTES, removeProjectFile, uploadProjectFile } from "@/lib/portal/files";
import { postMessage } from "@/lib/portal/messages";
import { messageError, uploadError } from "@/lib/portal/wording";
import { publicUrl } from "@/lib/public-url";
import { requireStudioContext, requireWritableStudio } from "@/lib/session";
import { getStorage } from "@/lib/storage/server";

export type PortalLinkState = { error?: string; link?: string; emailed?: boolean } | null;

const warn = (what: string, error: unknown) =>
  console.error(`Could not ${what}:`, error instanceof Error ? error.message : error);

/** Creates a portal link, emails it when the client has an address, and shows it once. */
export async function createPortalLinkAction(clientId: string): Promise<PortalLinkState> {
  const { user, workspace } = await requireWritableStudio();
  const db = getDb();
  const result = await issuePortalLink(db, workspace.id, clientId, { actorId: user.id });
  if (!result.ok) {
    return {
      error:
        result.reason === "rate_limited"
          ? "Several links were made for this client in the last hour. Use the latest one, or try again later."
          : "This client no longer exists.",
    };
  }
  const link = publicUrl(`/p/${result.token}`);
  let emailed = false;
  if (result.client.email) {
    try {
      const email = await portalLinkEmail({
        studioName: workspace.name,
        clientName: result.client.name,
        url: link,
        expiresAt: result.expiresAt,
      });
      await getMailer().send({ to: result.client.email, ...email });
      emailed = true;
    } catch (error) {
      warn("email the portal link", error);
    }
  }
  refresh();
  return { link, emailed };
}

export async function revokePortalAccessAction(clientId: string): Promise<FormState> {
  // Revoking takes access away, so a read-only studio can still do it.
  const { user, workspace } = await requireStudioContext();
  await revokePortalAccess(getDb(), workspace.id, user.id, clientId);
  refresh();
  return null;
}

export async function sendMessageAction(
  projectId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user, workspace } = await requireWritableStudio();
  const db = getDb();
  const body = formData.get("body");
  const result = await postMessage(
    db,
    workspace.id,
    projectId,
    { kind: "studio", userId: user.id },
    typeof body === "string" ? body : "",
  );
  if (!result.ok) return messageError(result.reason);
  // Email after the message is saved; a failed email never loses the message.
  try {
    const found = await getProject(db, workspace.id, projectId);
    const client = found?.client;
    if (client?.email) {
      let url: string | null = null;
      // Only while the portal is on, so a reply never turns access back on.
      if (await portalIsOn(db, workspace.id, client.id)) {
        const link = await issuePortalLink(db, workspace.id, client.id, {
          actorId: user.id,
          enforceLimit: false,
        });
        if (link.ok) url = publicUrl(`/p/${link.token}/projects/${projectId}`);
      }
      const email = await studioMessageEmail({
        studioName: workspace.name,
        clientName: client.name,
        projectTitle: result.projectTitle,
        body: typeof body === "string" ? body.trim() : "",
        url,
      });
      await getMailer().send({ to: client.email, ...email, replyTo: user.email || undefined });
    }
  } catch (error) {
    warn("email the message", error);
  }
  refresh();
  return null;
}

export async function uploadFileAction(
  projectId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user, workspace } = await requireWritableStudio();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { fieldErrors: { file: "Choose a file to share." } };
  }
  if (file.size > MAX_FILE_BYTES) return { fieldErrors: { file: "Files can be up to 10 MB." } };
  const result = await uploadProjectFile(
    getDb(),
    getStorage(),
    workspace.id,
    projectId,
    { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) },
    { kind: "studio", userId: user.id },
  );
  if (!result.ok) return uploadError(result.reason);
  refresh();
  return null;
}

export async function removeFileAction(fileId: string): Promise<FormState> {
  const { workspace } = await requireWritableStudio();
  const removed = await removeProjectFile(getDb(), getStorage(), workspace.id, fileId);
  refresh();
  return removed ? null : { error: "That file was already removed." };
}
