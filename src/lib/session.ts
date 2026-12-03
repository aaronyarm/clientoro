import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getAuth } from "./auth";
import { getDeployment } from "./deployment";
import { getAccess } from "./subscription/access";
import { accessConfig } from "./subscription/config";
import { ensureWorkspaceForUser, getMembership } from "./workspaces";

/**
 * Data access entry point for studio pages: the signed-in user and their
 * workspace. Redirects to /login when there is no session. Call it inside a
 * Suspense boundary (it reads request headers).
 */
export async function requireStudioContext() {
  // Read the request first so prerendering stops here, before any env or DB access.
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) redirect("/login");

  const db = getDb();
  const user = { id: session.user.id, name: session.user.name, email: session.user.email };
  const membership =
    (await getMembership(db, user.id)) ?? (await ensureWorkspaceForUser(db, user, getDeployment()));

  return { user, workspace: membership.workspace, role: membership.role };
}

/**
 * Like requireStudioContext, for anything that creates, changes or sends. A
 * read-only cloud studio (trial over, no subscription) is sent to the Plan page
 * instead. Self-hosted studios are never read-only.
 */
export async function requireWritableStudio() {
  const context = await requireStudioContext();
  const access = await getAccess(getDb(), accessConfig(), context.workspace.id);
  if (!access.writable) redirect("/app/billing?read-only=1");
  return context;
}
