import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { clients, projects } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "./activity";
import { isUuid, type ClientInput } from "./validation";

export type Client = typeof clients.$inferSelect;

/** Escapes LIKE wildcards so a search for "50%" matches the text "50%". */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * Clients in the workspace, newest first, each with a project count.
 * With a query, matches name or email (case-insensitive substring).
 */
export async function listClients(
  db: AnyDb,
  workspaceId: string,
  options: { query?: string; limit?: number } = {},
) {
  const conditions = [eq(clients.workspaceId, workspaceId)];
  const q = options.query?.trim();
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    conditions.push(or(ilike(clients.name, pattern), ilike(clients.email, pattern))!);
  }
  const projectCount = db
    .select({ clientId: projects.clientId, n: count().as("n") })
    .from(projects)
    .where(eq(projects.workspaceId, workspaceId))
    .groupBy(projects.clientId)
    .as("project_count");

  return db
    .select({
      id: clients.id,
      name: clients.name,
      email: clients.email,
      phone: clients.phone,
      createdAt: clients.createdAt,
      projectCount: sql<number>`coalesce(${projectCount.n}, 0)`.mapWith(Number),
    })
    .from(clients)
    .leftJoin(projectCount, eq(projectCount.clientId, clients.id))
    .where(and(...conditions))
    .orderBy(q ? asc(clients.name) : desc(clients.createdAt), asc(clients.id))
    .limit(options.limit ?? 200);
}

export async function getClient(db: AnyDb, workspaceId: string, clientId: string) {
  if (!isUuid(clientId)) return null;
  const [row] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.workspaceId, workspaceId), eq(clients.id, clientId)))
    .limit(1);
  return row ?? null;
}

export async function createClient(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  input: ClientInput,
): Promise<Client> {
  return db.transaction(async (tx) => {
    const [client] = await tx
      .insert(clients)
      .values({ workspaceId, ...input })
      .returning();
    await recordActivity(tx, workspaceId, {
      clientId: client!.id,
      actorId,
      kind: "client_created",
      data: { name: client!.name },
    });
    return client!;
  });
}

/** Returns the updated client, or null if it is not in this workspace. */
export async function updateClient(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  clientId: string,
  input: ClientInput,
): Promise<Client | null> {
  if (!isUuid(clientId)) return null;
  return db.transaction(async (tx) => {
    const [client] = await tx
      .update(clients)
      .set(input)
      .where(and(eq(clients.workspaceId, workspaceId), eq(clients.id, clientId)))
      .returning();
    if (!client) return null;
    await recordActivity(tx, workspaceId, {
      clientId,
      actorId,
      kind: "client_updated",
      data: { name: client.name },
    });
    return client;
  });
}

export type DeleteClientResult = "deleted" | "not_found" | "has_projects";

/**
 * Deletes a client with no projects. Clients with projects stay: their
 * projects will hold contracts and payments that must be kept.
 */
export async function deleteClient(
  db: AnyDb,
  workspaceId: string,
  clientId: string,
): Promise<DeleteClientResult> {
  if (!isUuid(clientId)) return "not_found";
  return db.transaction(async (tx) => {
    const [owned] = await tx
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.workspaceId, workspaceId), eq(clients.id, clientId)))
      .limit(1)
      .for("update");
    if (!owned) return "not_found";
    const [linked] = await tx
      .select({ n: count() })
      .from(projects)
      .where(and(eq(projects.workspaceId, workspaceId), eq(projects.clientId, clientId)));
    if ((linked?.n ?? 0) > 0) return "has_projects";
    await tx
      .delete(clients)
      .where(and(eq(clients.workspaceId, workspaceId), eq(clients.id, clientId)));
    return "deleted";
  });
}
