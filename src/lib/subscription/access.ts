import { and, eq, inArray, isNotNull, isNull, lte, ne, notExists, sql } from "drizzle-orm";
import { subscriptions, workspaces } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import type { AccessConfig } from "./config";

/** Provider statuses that keep a studio writable. past_due keeps access while the provider retries the card. */
export const ACCESS_STATUSES = ["active", "trialing", "past_due"] as const;

export type Access =
  /** Self-hosted, or the cloud before billing is set up: nothing is ever locked. */
  | { state: "unlimited"; writable: true }
  | { state: "trial"; writable: true; trialEndsAt: Date }
  | {
      state: "subscribed";
      writable: true;
      status: string;
      cancelAtPeriodEnd: boolean;
      currentPeriodEnd: Date | null;
    }
  /** Trial over or subscription ended: the studio can read and export, not create or send. */
  | { state: "read_only"; writable: false; trialEndsAt: Date | null };

const DAY = 86_400_000;

export const grantsAccess = (status: string | null | undefined) =>
  status !== null &&
  status !== undefined &&
  (ACCESS_STATUSES as readonly string[]).includes(status);

/** Pure decision from stored rows. */
export function decideAccess(
  config: AccessConfig,
  workspace: { trialEndsAt: Date | null },
  subscription: {
    status: string;
    cancelAtPeriodEnd: boolean;
    currentPeriodEnd: Date | null;
  } | null,
  now: Date,
): Access {
  if (config.deployment !== "cloud" || !config.billingEnabled) {
    return { state: "unlimited", writable: true };
  }
  if (subscription && grantsAccess(subscription.status)) {
    return {
      state: "subscribed",
      writable: true,
      status: subscription.status,
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      currentPeriodEnd: subscription.currentPeriodEnd,
    };
  }
  if (workspace.trialEndsAt && workspace.trialEndsAt > now) {
    return { state: "trial", writable: true, trialEndsAt: workspace.trialEndsAt };
  }
  return { state: "read_only", writable: false, trialEndsAt: workspace.trialEndsAt };
}

/**
 * Starts the trial of every cloud workspace that has none yet. The clock starts
 * when billing is switched on (or at sign-up after that), never earlier, so
 * studios from the preview get the full trial.
 */
export async function startPendingTrials(
  db: AnyDb,
  config: AccessConfig,
  now: Date,
  workspaceId?: string,
) {
  if (config.deployment !== "cloud" || !config.billingEnabled) return;
  const conditions = [isNull(workspaces.trialEndsAt), ne(workspaces.plan, "self_host")];
  if (workspaceId) conditions.push(eq(workspaces.id, workspaceId));
  await db
    .update(workspaces)
    .set({ trialEndsAt: new Date(now.getTime() + config.trialDays * DAY) })
    .where(and(...conditions));
}

/** The studio's access now. Starts its trial on first call once billing is on. */
export async function getAccess(
  db: AnyDb,
  config: AccessConfig,
  workspaceId: string,
  now = new Date(),
): Promise<Access> {
  if (config.deployment !== "cloud" || !config.billingEnabled)
    return { state: "unlimited", writable: true };
  await startPendingTrials(db, config, now, workspaceId);
  const [row] = await db
    .select({ trialEndsAt: workspaces.trialEndsAt, subscription: subscriptions })
    .from(workspaces)
    .leftJoin(subscriptions, eq(subscriptions.workspaceId, workspaces.id))
    .where(eq(workspaces.id, workspaceId));
  if (!row) throw new Error("Workspace not found");
  return decideAccess(config, row, row.subscription, now);
}

/**
 * Workspaces that are read-only now, for the worker: their workflows and
 * invoice reminders pause. Empty when billing is off.
 */
export async function readOnlyWorkspaceIds(
  db: AnyDb,
  config: AccessConfig,
  now = new Date(),
): Promise<Set<string>> {
  if (config.deployment !== "cloud" || !config.billingEnabled) return new Set();
  await startPendingTrials(db, config, now);
  const rows = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(
      and(
        ne(workspaces.plan, "self_host"),
        isNotNull(workspaces.trialEndsAt),
        lte(workspaces.trialEndsAt, now),
        notExists(
          db
            .select({ one: sql`1` })
            .from(subscriptions)
            .where(
              and(
                eq(subscriptions.workspaceId, workspaces.id),
                inArray(subscriptions.status, [...ACCESS_STATUSES]),
              ),
            ),
        ),
      ),
    );
  return new Set(rows.map((r) => r.id));
}

/** Whole days left in a trial, at least 1 while it runs. */
export function trialDaysLeft(trialEndsAt: Date, now = new Date()): number {
  return Math.max(1, Math.ceil((trialEndsAt.getTime() - now.getTime()) / DAY));
}
