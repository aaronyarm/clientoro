import { clients, projects, users, workspaceMembers, workspaces } from "@/db/schema";
import type { AnyDb } from "@/db/types";

let sequence = 0;
const next = () => ++sequence;

/** A workspace with an owner user. Fictional names only. */
export async function createWorkspace(
  db: AnyDb,
  overrides: Partial<typeof workspaces.$inferInsert> = {},
) {
  const n = next();
  const [user] = await db
    .insert(users)
    .values({ name: `Studio Owner ${n}`, email: `owner${n}@example.com` })
    .returning();
  const [workspace] = await db
    .insert(workspaces)
    .values({ name: `Test Studio ${n}`, slug: `test-studio-${n}`, ...overrides })
    .returning();
  await db
    .insert(workspaceMembers)
    .values({ workspaceId: workspace!.id, userId: user!.id, role: "owner" });
  return { workspace: workspace!, user: user! };
}

export async function createClientRow(
  db: AnyDb,
  workspaceId: string,
  overrides: Partial<typeof clients.$inferInsert> = {},
) {
  const n = next();
  const [client] = await db
    .insert(clients)
    .values({ workspaceId, name: `Client ${n}`, email: `client${n}@example.com`, ...overrides })
    .returning();
  return client!;
}

export async function createProjectRow(
  db: AnyDb,
  workspaceId: string,
  clientId: string,
  overrides: Partial<typeof projects.$inferInsert> = {},
) {
  const n = next();
  const [project] = await db
    .insert(projects)
    .values({ workspaceId, clientId, title: `Project ${n}`, ...overrides })
    .returning();
  return project!;
}
