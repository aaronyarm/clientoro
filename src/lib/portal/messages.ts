import { and, asc, count, eq, gte } from "drizzle-orm";
import { messages, projects, users } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "@/lib/crm/activity";
import { isUuid } from "@/lib/crm/validation";

export const MAX_MESSAGE_LENGTH = 5000;
/** Client messages per project per hour. */
export const CLIENT_MESSAGE_LIMIT = 20;

export type PostResult =
  | { ok: true; messageId: string; projectTitle: string; clientId: string }
  | { ok: false; reason: "not_found" | "empty" | "too_long" | "rate_limited" };

export async function postMessage(
  db: AnyDb,
  workspaceId: string,
  projectId: string,
  author: { kind: "studio"; userId: string } | { kind: "client" },
  rawBody: string,
  now = new Date(),
): Promise<PostResult> {
  if (!isUuid(projectId)) return { ok: false, reason: "not_found" };
  const body = rawBody.replace(/\r\n/g, "\n").trim();
  if (!body) return { ok: false, reason: "empty" };
  if (body.length > MAX_MESSAGE_LENGTH) return { ok: false, reason: "too_long" };
  const [project] = await db
    .select({ id: projects.id, title: projects.title, clientId: projects.clientId })
    .from(projects)
    .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)));
  if (!project) return { ok: false, reason: "not_found" };
  const fromClient = author.kind === "client";
  if (fromClient) {
    const [recent] = await db
      .select({ n: count() })
      .from(messages)
      .where(
        and(
          eq(messages.workspaceId, workspaceId),
          eq(messages.projectId, projectId),
          eq(messages.fromClient, true),
          gte(messages.createdAt, new Date(now.getTime() - 60 * 60_000)),
        ),
      );
    if ((recent?.n ?? 0) >= CLIENT_MESSAGE_LIMIT) return { ok: false, reason: "rate_limited" };
  }
  const [message] = await db
    .insert(messages)
    .values({
      workspaceId,
      projectId,
      authorId: author.kind === "studio" ? author.userId : null,
      fromClient,
      body,
      createdAt: now,
    })
    .returning({ id: messages.id });
  await recordActivity(db, workspaceId, {
    clientId: project.clientId,
    projectId,
    actorId: author.kind === "studio" ? author.userId : null,
    kind: fromClient ? "message_received" : "message_sent",
  });
  return {
    ok: true,
    messageId: message!.id,
    projectTitle: project.title,
    clientId: project.clientId,
  };
}

export async function listMessages(db: AnyDb, workspaceId: string, projectId: string) {
  if (!isUuid(projectId)) return [];
  return db
    .select({
      id: messages.id,
      body: messages.body,
      fromClient: messages.fromClient,
      authorName: users.name,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .leftJoin(users, eq(users.id, messages.authorId))
    .where(and(eq(messages.workspaceId, workspaceId), eq(messages.projectId, projectId)))
    .orderBy(asc(messages.createdAt), asc(messages.id))
    .limit(500);
}

export type MessageItem = Awaited<ReturnType<typeof listMessages>>[number];
