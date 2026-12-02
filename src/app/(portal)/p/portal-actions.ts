"use server";

import { refresh } from "next/cache";
import { getDb } from "@/db/client";
import { clientActivityEmail, portalLinkEmail } from "@/emails/portal";
import type { FormState } from "@/lib/crm/form-state";
import { getMailer } from "@/lib/email/server";
import { requestFreshLink, type PortalAccess } from "@/lib/portal/access";
import { getPortalProject } from "@/lib/portal/data";
import { MAX_FILE_BYTES } from "@/lib/portal/files";
import { clientPostMessage, clientUpload } from "@/lib/portal/scoped";
import { messageError, uploadError } from "@/lib/portal/wording";
import { publicUrl } from "@/lib/public-url";
import { getStorage } from "@/lib/storage/server";
import { ownerEmails } from "@/lib/workspaces";

// Portal actions. The token and project id are bound on the server page;
// every call checks the token again and that the project is the client's.

export type FreshLinkState = { error?: string; done?: boolean } | null;

const warn = (what: string, error: unknown) =>
  console.error(`Could not ${what}:`, error instanceof Error ? error.message : error);

/** From an expired link: email a new one to the address the studio has on file. */
export async function requestFreshLinkAction(token: string): Promise<FreshLinkState> {
  const result = await requestFreshLink(getDb(), token);
  if (!result.ok) {
    switch (result.reason) {
      case "rate_limited":
        return { error: "A new link was sent recently. Check your email, including spam." };
      case "no_email":
        return { error: "The studio doesn't have an email for you. Ask them for a new link." };
      case "not_expired":
        return { done: true };
      default:
        return { error: "This link can't be renewed. Ask the studio for a new one." };
    }
  }
  try {
    const email = await portalLinkEmail({
      studioName: result.workspace.name,
      clientName: result.client.name,
      url: publicUrl(`/p/${result.token}`),
      expiresAt: result.expiresAt,
    });
    await getMailer().send({ to: result.client.email!, ...email });
  } catch (error) {
    warn("email a fresh portal link", error);
    return { error: "The email couldn't be sent. Try again in a few minutes." };
  }
  return { done: true };
}

async function tellStudio(
  access: PortalAccess,
  projectId: string,
  projectTitle: string,
  body: string | null,
  fileName: string | null,
) {
  try {
    const to = await ownerEmails(getDb(), access.workspaceId);
    if (to.length === 0) return;
    const email = await clientActivityEmail({
      studioName: access.workspace.name,
      clientName: access.client.name,
      projectTitle,
      body,
      fileName,
      url: publicUrl(`/app/projects/${projectId}`),
    });
    await getMailer().send({ to, ...email, replyTo: access.client.email || undefined });
  } catch (error) {
    warn("tell the studio", error);
  }
}

export async function clientMessageAction(
  token: string,
  projectId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const raw = formData.get("body");
  const body = typeof raw === "string" ? raw : "";
  const result = await clientPostMessage(getDb(), token, projectId, body);
  if (!result.ok) return messageError(result.reason);
  await tellStudio(result.access!, projectId, result.projectTitle, body.trim(), null);
  refresh();
  return null;
}

export async function clientUploadAction(
  token: string,
  projectId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { fieldErrors: { file: "Choose a file to share." } };
  }
  if (file.size > MAX_FILE_BYTES) return uploadError("too_large");
  const db = getDb();
  const result = await clientUpload(db, getStorage(), token, projectId, {
    name: file.name,
    bytes: new Uint8Array(await file.arrayBuffer()),
  });
  if (!result.ok) return uploadError(result.reason);
  const access = result.access!;
  const project = await getPortalProject(db, access, projectId);
  await tellStudio(access, projectId, project?.title ?? "your project", null, result.name);
  refresh();
  return null;
}
