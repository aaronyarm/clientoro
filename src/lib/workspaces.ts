import { and, count, eq } from "drizzle-orm";
import { users, workspaceMembers, workspaces } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import type { Deployment } from "./deployment";

export function slugify(input: string): string {
  const slug = input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  return slug || "studio";
}

/** Appends a short random suffix so slugs stay unique without a lookup loop. */
export function uniqueSlug(input: string): string {
  const suffix = crypto.randomUUID().slice(0, 6);
  return `${slugify(input)}-${suffix}`;
}

export type SignupPolicy = { deployment: Deployment; allowSignup: boolean };

/**
 * Self-host: only the first user may sign up, unless ALLOW_SIGNUP=true.
 * Further studio users join through invites (a later milestone).
 * Cloud: anyone may sign up; each sign-up gets its own workspace.
 */
export async function isSignupOpen(db: AnyDb, policy: SignupPolicy): Promise<boolean> {
  if (policy.deployment === "cloud" || policy.allowSignup) return true;
  const [row] = await db.select({ n: count() }).from(users);
  return (row?.n ?? 0) === 0;
}

/**
 * Creates a workspace owned by the user if they are not a member of any
 * workspace yet. Idempotent: safe to call again after a partial failure.
 * A new user never joins an existing workspace implicitly.
 */
export async function ensureWorkspaceForUser(
  db: AnyDb,
  user: { id: string; name: string },
  deployment: Deployment,
) {
  return db.transaction(async (tx) => {
    const existing = await tx
      .select({ workspace: workspaces, role: workspaceMembers.role })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(eq(workspaceMembers.userId, user.id))
      .limit(1);
    if (existing[0]) return existing[0];

    const firstName = user.name.trim().split(/\s+/)[0] || "My";
    const name = `${firstName}'s studio`;
    const [workspace] = await tx
      .insert(workspaces)
      .values({
        name,
        slug: uniqueSlug(name),
        plan: deployment === "cloud" ? "cloud_solo" : "self_host",
      })
      .returning();
    await tx
      .insert(workspaceMembers)
      .values({ workspaceId: workspace.id, userId: user.id, role: "owner" });
    return { workspace, role: "owner" as const };
  });
}

/** The user's workspace membership, or null. Every studio query is scoped from this. */
export async function getMembership(db: AnyDb, userId: string) {
  const [row] = await db
    .select({ workspace: workspaces, role: workspaceMembers.role })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(eq(workspaceMembers.userId, userId))
    .limit(1);
  return row ?? null;
}

/** Email addresses of the workspace owners, for studio notifications. */
export async function ownerEmails(db: AnyDb, workspaceId: string): Promise<string[]> {
  const rows = await db
    .select({ email: users.email })
    .from(workspaceMembers)
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.role, "owner")));
  return rows.map((r) => r.email);
}
