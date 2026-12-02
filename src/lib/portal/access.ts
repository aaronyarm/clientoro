import { and, count, desc, eq, gte, isNull, max } from "drizzle-orm";
import { clients, portalLinks, workspaces } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "@/lib/crm/activity";
import { isUuid } from "@/lib/crm/validation";
import { isPublicToken, newPublicToken, sha256Hex } from "@/lib/esign/hash";

/** How long a portal link works. Links are multi-use until then, or until revoked. */
export const PORTAL_LINK_DAYS = 14;
/** At most this many new links per client per hour, from the studio and the client together. */
export const LINK_LIMIT = 5;
const HOUR = 60 * 60_000;

type Client = typeof clients.$inferSelect;
type Workspace = typeof workspaces.$inferSelect;

/** What a valid portal token grants: one client in one workspace, nothing else. */
export type PortalAccess = {
  linkId: string;
  workspaceId: string;
  clientId: string;
  client: Client;
  workspace: Workspace;
  expiresAt: Date;
};

export type PortalLookup =
  | { status: "ok"; access: PortalAccess }
  | { status: "expired"; studioName: string; canResend: boolean }
  | { status: "revoked"; studioName: string }
  | { status: "invalid" };

export type IssueResult =
  | { ok: true; token: string; expiresAt: Date; client: Client; workspace: Workspace }
  | { ok: false; reason: "not_found" | "rate_limited" };

async function recentLinks(db: AnyDb, workspaceId: string, clientId: string, now: Date) {
  const [row] = await db
    .select({ n: count() })
    .from(portalLinks)
    .where(
      and(
        eq(portalLinks.workspaceId, workspaceId),
        eq(portalLinks.clientId, clientId),
        eq(portalLinks.forNotification, false),
        gte(portalLinks.createdAt, new Date(now.getTime() - HOUR)),
      ),
    );
  return row?.n ?? 0;
}

/**
 * Creates a new portal link for a client and returns the token, which is
 * shown or emailed once and never stored. `enforceLimit: false` is for links
 * inside notification emails, so a busy thread never blocks a reply.
 */
export async function issuePortalLink(
  db: AnyDb,
  workspaceId: string,
  clientId: string,
  options: {
    actorId?: string | null;
    now?: Date;
    enforceLimit?: boolean;
    by?: "studio" | "client";
  } = {},
): Promise<IssueResult> {
  const now = options.now ?? new Date();
  if (!isUuid(clientId)) return { ok: false, reason: "not_found" };
  const [row] = await db
    .select({ client: clients, workspace: workspaces })
    .from(clients)
    .innerJoin(workspaces, eq(workspaces.id, clients.workspaceId))
    .where(and(eq(clients.workspaceId, workspaceId), eq(clients.id, clientId)));
  if (!row) return { ok: false, reason: "not_found" };
  if (
    options.enforceLimit !== false &&
    (await recentLinks(db, workspaceId, clientId, now)) >= LINK_LIMIT
  ) {
    return { ok: false, reason: "rate_limited" };
  }
  const token = newPublicToken();
  const expiresAt = new Date(now.getTime() + PORTAL_LINK_DAYS * 24 * HOUR);
  await db.insert(portalLinks).values({
    workspaceId,
    clientId,
    tokenHash: sha256Hex(token),
    createdBy: options.actorId ?? null,
    forNotification: options.enforceLimit === false,
    expiresAt,
    createdAt: now,
  });
  if (options.enforceLimit !== false) {
    await recordActivity(db, workspaceId, {
      clientId,
      actorId: options.actorId ?? null,
      kind: "portal_link_sent",
      data: { by: options.by ?? "studio" },
    });
  }
  return { ok: true, token, expiresAt, client: row.client, workspace: row.workspace };
}

async function findLink(db: AnyDb, token: string) {
  if (!isPublicToken(token)) return null;
  const [row] = await db
    .select({ link: portalLinks, client: clients, workspace: workspaces })
    .from(portalLinks)
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, portalLinks.workspaceId), eq(clients.id, portalLinks.clientId)),
    )
    .innerJoin(workspaces, eq(workspaces.id, portalLinks.workspaceId))
    .where(eq(portalLinks.tokenHash, sha256Hex(token)));
  return row ?? null;
}

/**
 * Looks up a portal token. Every page, action and download calls this, so a
 * revoked or expired link stops working everywhere at once.
 */
export async function resolvePortalToken(
  db: AnyDb,
  token: string,
  now = new Date(),
): Promise<PortalLookup> {
  const row = await findLink(db, token);
  if (!row) return { status: "invalid" };
  const { link, client, workspace } = row;
  if (link.revokedAt) return { status: "revoked", studioName: workspace.name };
  if (link.expiresAt <= now) {
    return { status: "expired", studioName: workspace.name, canResend: Boolean(client.email) };
  }
  if (!link.lastUsedAt || now.getTime() - link.lastUsedAt.getTime() > 5 * 60_000) {
    await db.update(portalLinks).set({ lastUsedAt: now }).where(eq(portalLinks.id, link.id));
  }
  return {
    status: "ok",
    access: {
      linkId: link.id,
      workspaceId: link.workspaceId,
      clientId: link.clientId,
      client,
      workspace,
      expiresAt: link.expiresAt,
    },
  };
}

/**
 * From an expired link, sends a fresh one to the email the studio has on
 * file (never to a typed address). Revoked links can't do this: revoking
 * marks every link the client has, expired ones included.
 */
export async function requestFreshLink(
  db: AnyDb,
  token: string,
  now = new Date(),
): Promise<IssueResult | { ok: false; reason: "not_expired" | "no_email" | "revoked" }> {
  const row = await findLink(db, token);
  if (!row) return { ok: false, reason: "not_found" };
  if (row.link.revokedAt) return { ok: false, reason: "revoked" };
  if (row.link.expiresAt > now) return { ok: false, reason: "not_expired" };
  if (!row.client.email) return { ok: false, reason: "no_email" };
  return issuePortalLink(db, row.link.workspaceId, row.link.clientId, { now, by: "client" });
}

/** Turns off every portal link the client has, expired ones too. */
export async function revokePortalAccess(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  clientId: string,
  now = new Date(),
): Promise<number> {
  if (!isUuid(clientId)) return 0;
  const revoked = await db
    .update(portalLinks)
    .set({ revokedAt: now })
    .where(
      and(
        eq(portalLinks.workspaceId, workspaceId),
        eq(portalLinks.clientId, clientId),
        isNull(portalLinks.revokedAt),
      ),
    )
    .returning({ id: portalLinks.id });
  if (revoked.length > 0) {
    await recordActivity(db, workspaceId, { clientId, actorId, kind: "portal_access_revoked" });
  }
  return revoked.length;
}

/** For the client page: whether the portal is on, and when the client last used it. */
export async function portalSummary(
  db: AnyDb,
  workspaceId: string,
  clientId: string,
  now = new Date(),
) {
  if (!isUuid(clientId)) return { active: 0, lastUsedAt: null, latest: null };
  const rows = await db
    .select({
      expiresAt: portalLinks.expiresAt,
      revokedAt: portalLinks.revokedAt,
      createdAt: portalLinks.createdAt,
    })
    .from(portalLinks)
    .where(
      and(
        eq(portalLinks.workspaceId, workspaceId),
        eq(portalLinks.clientId, clientId),
        eq(portalLinks.forNotification, false),
      ),
    )
    .orderBy(desc(portalLinks.createdAt))
    .limit(200);
  const [used] = await db
    .select({ at: max(portalLinks.lastUsedAt) })
    .from(portalLinks)
    .where(and(eq(portalLinks.workspaceId, workspaceId), eq(portalLinks.clientId, clientId)));
  const active = rows.filter((r) => !r.revokedAt && r.expiresAt > now);
  return {
    active: active.length,
    lastUsedAt: used?.at ?? null,
    latest: active[0]?.expiresAt ?? null,
  };
}

/**
 * Whether a studio reply may carry a fresh portal link: only while the
 * client's newest link isn't revoked, so a reply never turns access back on.
 */
export async function portalIsOn(db: AnyDb, workspaceId: string, clientId: string) {
  const [latest] = await db
    .select({ revokedAt: portalLinks.revokedAt })
    .from(portalLinks)
    .where(and(eq(portalLinks.workspaceId, workspaceId), eq(portalLinks.clientId, clientId)))
    .orderBy(desc(portalLinks.createdAt))
    .limit(1);
  return Boolean(latest && !latest.revokedAt);
}
