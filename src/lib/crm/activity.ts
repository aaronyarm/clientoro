import { and, desc, eq } from "drizzle-orm";
import { activityEvents, clients, projects, users, type ActivityKind } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { isUuid } from "./validation";

type Tx = Parameters<Parameters<AnyDb["transaction"]>[0]>[0];

export type ActivityInput = {
  clientId: string;
  projectId?: string | null;
  actorId?: string | null;
  kind: ActivityKind;
  data?: Record<string, unknown>;
};

export async function recordActivity(db: AnyDb | Tx, workspaceId: string, event: ActivityInput) {
  await db.insert(activityEvents).values({
    workspaceId,
    clientId: event.clientId,
    projectId: event.projectId ?? null,
    actorId: event.actorId ?? null,
    kind: event.kind,
    data: event.data ?? {},
  });
}

export async function listActivity(
  db: AnyDb,
  workspaceId: string,
  filter: { clientId?: string; projectId?: string; limit?: number } = {},
) {
  if ([filter.clientId, filter.projectId].some((id) => id !== undefined && !isUuid(id))) return [];
  const conditions = [eq(activityEvents.workspaceId, workspaceId)];
  if (filter.clientId) conditions.push(eq(activityEvents.clientId, filter.clientId));
  if (filter.projectId) conditions.push(eq(activityEvents.projectId, filter.projectId));
  return db
    .select({
      id: activityEvents.id,
      kind: activityEvents.kind,
      data: activityEvents.data,
      clientId: activityEvents.clientId,
      projectId: activityEvents.projectId,
      createdAt: activityEvents.createdAt,
      actorName: users.name,
      clientName: clients.name,
      projectTitle: projects.title,
    })
    .from(activityEvents)
    .leftJoin(users, eq(users.id, activityEvents.actorId))
    .innerJoin(
      clients,
      and(
        eq(clients.workspaceId, activityEvents.workspaceId),
        eq(clients.id, activityEvents.clientId),
      ),
    )
    .leftJoin(
      projects,
      and(
        eq(projects.workspaceId, activityEvents.workspaceId),
        eq(projects.id, activityEvents.projectId),
      ),
    )
    .where(and(...conditions))
    .orderBy(desc(activityEvents.createdAt), desc(activityEvents.id))
    .limit(filter.limit ?? 50);
}

export type ActivityItem = Awaited<ReturnType<typeof listActivity>>[number];
