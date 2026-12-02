import { and, desc, eq } from "drizzle-orm";
import {
  clients,
  formRequests,
  forms,
  formSubmissions,
  projects,
  workspaces,
  type FormAnswers,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "@/lib/crm/activity";
import { isUuid } from "@/lib/crm/validation";
import { isPublicToken, newPublicToken } from "@/lib/esign/hash";
import { parseFields, validateAnswers } from "./fields";

/**
 * Sends a questionnaire to a project's client: the form's fields are copied
 * into the request, so editing the form later doesn't change what was sent.
 */
export async function sendQuestionnaire(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  projectId: string,
  formId: string,
) {
  if (!isUuid(projectId) || !isUuid(formId))
    return { ok: false, error: "Choose a questionnaire." } as const;
  return db.transaction(async (tx) => {
    const [form] = await tx
      .select()
      .from(forms)
      .where(
        and(
          eq(forms.workspaceId, workspaceId),
          eq(forms.id, formId),
          eq(forms.kind, "questionnaire"),
        ),
      );
    const [project] = await tx
      .select({ id: projects.id, clientId: projects.clientId, title: projects.title })
      .from(projects)
      .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)));
    if (!form || form.archivedAt || !project) {
      return { ok: false, error: "That questionnaire or project no longer exists." } as const;
    }
    const fields = parseFields(form.fields);
    if (fields.length === 0) {
      return { ok: false, error: "Add at least one question before sending." } as const;
    }
    const [request] = await tx
      .insert(formRequests)
      .values({
        workspaceId,
        formId: form.id,
        projectId: project.id,
        title: form.title,
        intro: form.intro,
        fields,
        token: newPublicToken(),
      })
      .returning();
    await recordActivity(tx, workspaceId, {
      clientId: project.clientId,
      projectId: project.id,
      actorId,
      kind: "questionnaire_sent",
      data: { requestId: request!.id, title: request!.title },
    });
    const [client] = await tx
      .select({ name: clients.name, email: clients.email })
      .from(clients)
      .where(and(eq(clients.workspaceId, workspaceId), eq(clients.id, project.clientId)));
    return { ok: true, request: request!, client: client! } as const;
  });
}

export async function listRequestsForProject(db: AnyDb, workspaceId: string, projectId: string) {
  return db
    .select({
      id: formRequests.id,
      title: formRequests.title,
      status: formRequests.status,
      token: formRequests.token,
      sentAt: formRequests.sentAt,
      completedAt: formRequests.completedAt,
    })
    .from(formRequests)
    .where(and(eq(formRequests.workspaceId, workspaceId), eq(formRequests.projectId, projectId)))
    .orderBy(desc(formRequests.sentAt));
}

/** A questionnaire request and its answers, for the studio. */
export async function getRequest(db: AnyDb, workspaceId: string, requestId: string) {
  if (!isUuid(requestId)) return null;
  const [row] = await db
    .select({ request: formRequests, projectTitle: projects.title, clientName: clients.name })
    .from(formRequests)
    .innerJoin(
      projects,
      and(
        eq(projects.workspaceId, formRequests.workspaceId),
        eq(projects.id, formRequests.projectId),
      ),
    )
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(and(eq(formRequests.workspaceId, workspaceId), eq(formRequests.id, requestId)));
  if (!row) return null;
  const [submission] = await db
    .select()
    .from(formSubmissions)
    .where(
      and(eq(formSubmissions.workspaceId, workspaceId), eq(formSubmissions.requestId, requestId)),
    );
  return {
    ...row,
    request: { ...row.request, fields: parseFields(row.request.fields) },
    answers: submission?.answers ?? null,
  };
}

/** The questionnaire for the client's private link. */
export async function getRequestByToken(db: AnyDb, token: string) {
  if (!isPublicToken(token)) return null;
  const [row] = await db
    .select({
      request: formRequests,
      studioName: workspaces.name,
      clientName: clients.name,
      projectTitle: projects.title,
    })
    .from(formRequests)
    .innerJoin(workspaces, eq(workspaces.id, formRequests.workspaceId))
    .innerJoin(
      projects,
      and(
        eq(projects.workspaceId, formRequests.workspaceId),
        eq(projects.id, formRequests.projectId),
      ),
    )
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(eq(formRequests.token, token));
  if (!row) return null;
  return { ...row, request: { ...row.request, fields: parseFields(row.request.fields) } };
}

export type QuestionnaireSubmission =
  | {
      ok: true;
      workspaceId: string;
      requestId: string;
      projectId: string;
      title: string;
      clientName: string;
    }
  | { ok: false; reason: "not_found" | "already_completed" }
  | { ok: false; reason: "invalid"; errors: Record<string, string> };

/** The client sends their answers. Once only: the request locks and the submission is unique per request. */
export async function submitQuestionnaire(
  db: AnyDb,
  token: string,
  raw: FormAnswers,
): Promise<QuestionnaireSubmission> {
  const found = await getRequestByToken(db, token);
  if (!found) return { ok: false, reason: "not_found" };
  const result = validateAnswers(found.request.fields, raw);
  if (!result.ok) return { ok: false, reason: "invalid", errors: result.errors };
  return db.transaction(async (tx) => {
    const [request] = await tx
      .select()
      .from(formRequests)
      .where(eq(formRequests.id, found.request.id))
      .for("update");
    if (!request) return { ok: false, reason: "not_found" } as const;
    if (request.status === "completed") return { ok: false, reason: "already_completed" } as const;
    const [project] = await tx
      .select({ clientId: projects.clientId })
      .from(projects)
      .where(
        and(eq(projects.workspaceId, request.workspaceId), eq(projects.id, request.projectId)),
      );
    await tx.insert(formSubmissions).values({
      workspaceId: request.workspaceId,
      formId: request.formId,
      requestId: request.id,
      clientId: project!.clientId,
      projectId: request.projectId,
      fields: request.fields,
      answers: result.answers,
    });
    const now = new Date();
    await tx
      .update(formRequests)
      .set({ status: "completed", completedAt: now, updatedAt: now })
      .where(eq(formRequests.id, request.id));
    await recordActivity(tx, request.workspaceId, {
      clientId: project!.clientId,
      projectId: request.projectId,
      kind: "questionnaire_completed",
      data: { requestId: request.id, title: request.title },
    });
    return {
      ok: true,
      workspaceId: request.workspaceId,
      requestId: request.id,
      projectId: request.projectId,
      title: request.title,
      clientName: found.clientName,
    } as const;
  });
}
