import { and, asc, count, desc, eq, gte, ne, sql } from "drizzle-orm";
import { clients, notes, projects, type ProjectStage } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "./activity";
import type { Client } from "./clients";
import { canMoveStage, PROJECT_STAGES } from "./stages";
import { isUuid, type InquiryInput, type ProjectInput, type ProjectUpdate } from "./validation";

export type Project = typeof projects.$inferSelect;

const projectWithClient = {
  id: projects.id,
  title: projects.title,
  eventDate: projects.eventDate,
  stage: projects.stage,
  status: projects.status,
  clientId: projects.clientId,
  clientName: clients.name,
  createdAt: projects.createdAt,
  updatedAt: projects.updatedAt,
};

export async function listProjects(
  db: AnyDb,
  workspaceId: string,
  filter: { clientId?: string; stage?: ProjectStage; limit?: number } = {},
) {
  const conditions = [eq(projects.workspaceId, workspaceId)];
  if (filter.clientId) {
    if (!isUuid(filter.clientId)) return [];
    conditions.push(eq(projects.clientId, filter.clientId));
  }
  if (filter.stage) conditions.push(eq(projects.stage, filter.stage));
  return db
    .select(projectWithClient)
    .from(projects)
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(and(...conditions))
    .orderBy(sql`${projects.eventDate} asc nulls last`, desc(projects.createdAt), asc(projects.id))
    .limit(filter.limit ?? 500);
}

export type ProjectListItem = Awaited<ReturnType<typeof listProjects>>[number];

export async function getProject(db: AnyDb, workspaceId: string, projectId: string) {
  if (!isUuid(projectId)) return null;
  const [row] = await db
    .select({ project: projects, client: clients })
    .from(projects)
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
    .limit(1);
  return row ?? null;
}

/** Projects with an event on or after `fromDate` (YYYY-MM-DD), soonest first. */
export async function listUpcomingProjects(
  db: AnyDb,
  workspaceId: string,
  fromDate: string,
  limit = 5,
) {
  return db
    .select(projectWithClient)
    .from(projects)
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(
      and(
        eq(projects.workspaceId, workspaceId),
        gte(projects.eventDate, fromDate),
        ne(projects.stage, "archived"),
        ne(projects.status, "cancelled"),
      ),
    )
    .orderBy(asc(projects.eventDate), asc(projects.id))
    .limit(limit);
}

/** Project counts per stage for the workspace, every stage present. */
export async function countProjectsByStage(db: AnyDb, workspaceId: string) {
  const rows = await db
    .select({ stage: projects.stage, n: count() })
    .from(projects)
    .where(eq(projects.workspaceId, workspaceId))
    .groupBy(projects.stage);
  const counts = Object.fromEntries(PROJECT_STAGES.map((s) => [s, 0])) as Record<
    ProjectStage,
    number
  >;
  for (const row of rows) counts[row.stage] = row.n;
  return counts;
}

/** Returns the new project, or null if the client is not in this workspace. */
export async function createProject(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  clientId: string,
  input: ProjectInput,
): Promise<Project | null> {
  if (!isUuid(clientId)) return null;
  return db.transaction(async (tx) => {
    const [client] = await tx
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.workspaceId, workspaceId), eq(clients.id, clientId)))
      .limit(1);
    if (!client) return null;
    const [project] = await tx
      .insert(projects)
      .values({ workspaceId, clientId, ...input })
      .returning();
    await recordActivity(tx, workspaceId, {
      clientId,
      projectId: project!.id,
      actorId,
      kind: "project_created",
      data: { title: project!.title, stage: project!.stage },
    });
    return project!;
  });
}

export async function updateProject(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  projectId: string,
  input: ProjectUpdate,
): Promise<Project | null> {
  if (!isUuid(projectId)) return null;
  return db.transaction(async (tx) => {
    const [project] = await tx
      .update(projects)
      .set(input)
      .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
      .returning();
    if (!project) return null;
    await recordActivity(tx, workspaceId, {
      clientId: project.clientId,
      projectId,
      actorId,
      kind: "project_updated",
      data: { title: project.title },
    });
    return project;
  });
}

export type MoveStageResult =
  { ok: true; project: Project } | { ok: false; reason: "not_found" | "same_stage" };

/** Moves a project to another pipeline stage and logs it, in one transaction. */
export async function moveProjectStage(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  projectId: string,
  to: ProjectStage,
): Promise<MoveStageResult> {
  if (!isUuid(projectId)) return { ok: false, reason: "not_found" };
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ stage: projects.stage })
      .from(projects)
      .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
      .limit(1)
      .for("update");
    if (!current) return { ok: false, reason: "not_found" } as const;
    if (!canMoveStage(current.stage, to)) return { ok: false, reason: "same_stage" } as const;
    const [project] = await tx
      .update(projects)
      .set({ stage: to })
      .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
      .returning();
    await recordActivity(tx, workspaceId, {
      clientId: project!.clientId,
      projectId,
      actorId,
      kind: "stage_changed",
      data: { from: current.stage, to },
    });
    return { ok: true, project: project! } as const;
  });
}

/**
 * A new inquiry: creates the client, a project in the inquiry stage and,
 * when there is a message, a note with it. One transaction.
 */
export async function createInquiry(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  input: InquiryInput,
): Promise<{ client: Client; project: Project }> {
  return db.transaction(async (tx) => {
    const [client] = await tx
      .insert(clients)
      .values({ workspaceId, name: input.clientName, email: input.email, phone: input.phone })
      .returning();
    await recordActivity(tx, workspaceId, {
      clientId: client!.id,
      actorId,
      kind: "client_created",
      data: { name: client!.name },
    });
    const [project] = await tx
      .insert(projects)
      .values({
        workspaceId,
        clientId: client!.id,
        title: input.title,
        eventDate: input.eventDate,
        stage: "inquiry",
      })
      .returning();
    await recordActivity(tx, workspaceId, {
      clientId: client!.id,
      projectId: project!.id,
      actorId,
      kind: "project_created",
      data: { title: project!.title, stage: "inquiry" },
    });
    if (input.message) {
      await tx.insert(notes).values({
        workspaceId,
        clientId: client!.id,
        projectId: project!.id,
        authorId: actorId,
        body: input.message,
      });
      await recordActivity(tx, workspaceId, {
        clientId: client!.id,
        projectId: project!.id,
        actorId,
        kind: "note_added",
        data: { excerpt: excerpt(input.message) },
      });
    }
    return { client: client!, project: project! };
  });
}

export function excerpt(text: string, max = 140): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}
