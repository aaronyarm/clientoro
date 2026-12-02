import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { getAuth } from "./auth";
import { getDeployment } from "./deployment";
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
