import { and, desc, eq } from "drizzle-orm";
import { clients, notes, projects, users } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "./activity";
import { excerpt } from "./projects";
import { isUuid } from "./validation";

export type Note = typeof notes.$inferSelect;

/**
 * Adds a note to a client, or to one of the client's projects. Returns null
 * when the client (or the project) is not in this workspace.
 */
export async function addNote(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  target: { clientId: string; projectId?: string | null },
  body: string,
): Promise<Note | null> {
  const projectId = target.projectId ?? null;
  if (!isUuid(target.clientId) || (projectId !== null && !isUuid(projectId))) return null;
  return db.transaction(async (tx) => {
    const owner = projectId
      ? await tx
          .select({ id: projects.id })
          .from(projects)
          .where(
            and(
              eq(projects.workspaceId, workspaceId),
              eq(projects.id, projectId),
              eq(projects.clientId, target.clientId),
            ),
          )
          .limit(1)
      : await tx
          .select({ id: clients.id })
          .from(clients)
          .where(and(eq(clients.workspaceId, workspaceId), eq(clients.id, target.clientId)))
          .limit(1);
    if (!owner[0]) return null;
    const [note] = await tx
      .insert(notes)
      .values({ workspaceId, clientId: target.clientId, projectId, authorId: actorId, body })
      .returning();
    await recordActivity(tx, workspaceId, {
      clientId: target.clientId,
      projectId,
      actorId,
      kind: "note_added",
      data: { excerpt: excerpt(body) },
    });
    return note!;
  });
}

export async function listNotes(
  db: AnyDb,
  workspaceId: string,
  filter: { clientId?: string; projectId?: string },
) {
  if ([filter.clientId, filter.projectId].some((id) => id !== undefined && !isUuid(id))) return [];
  const conditions = [eq(notes.workspaceId, workspaceId)];
  if (filter.clientId) conditions.push(eq(notes.clientId, filter.clientId));
  if (filter.projectId) conditions.push(eq(notes.projectId, filter.projectId));
  return db
    .select({
      id: notes.id,
      body: notes.body,
      projectId: notes.projectId,
      projectTitle: projects.title,
      createdAt: notes.createdAt,
      authorName: users.name,
      source: notes.source,
    })
    .from(notes)
    .leftJoin(users, eq(users.id, notes.authorId))
    .leftJoin(
      projects,
      and(eq(projects.workspaceId, notes.workspaceId), eq(projects.id, notes.projectId)),
    )
    .where(and(...conditions))
    .orderBy(desc(notes.createdAt), desc(notes.id))
    .limit(200);
}

export async function deleteNote(db: AnyDb, workspaceId: string, noteId: string) {
  if (!isUuid(noteId)) return false;
  const deleted = await db
    .delete(notes)
    .where(and(eq(notes.workspaceId, workspaceId), eq(notes.id, noteId)))
    .returning({ id: notes.id });
  return deleted.length > 0;
}
