import { eq } from "drizzle-orm";
import { subscriptionEvents, subscriptions, workspaces } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { decideAccess, grantsAccess } from "./access";
import type { AccessConfig } from "./config";
import type { WebhookEvent } from "./provider";

export type ApplyResult = "applied" | "duplicate" | "ignored" | "stale";

/**
 * Applies one verified webhook delivery. The only place a subscription is
 * written. One transaction: a delivery id is recorded once (retries return
 * "duplicate"), and an event older than the stored one never overwrites it
 * (Polar does not promise order). When a read-only studio becomes writable,
 * automations_resume_at is set so its workflows skip the backlog.
 */
export async function applyWebhookEvent(
  db: AnyDb,
  config: AccessConfig,
  event: WebhookEvent,
  log: (message: string) => void = console.warn,
  now = new Date(),
): Promise<ApplyResult> {
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(subscriptionEvents)
      .values({ id: event.id, provider: "polar", type: event.type })
      .onConflictDoNothing()
      .returning({ id: subscriptionEvents.id });
    if (inserted.length === 0) return "duplicate";

    const sub = event.subscription;
    if (!sub) return "ignored";
    if (!sub.plan) {
      log(`[subscription] ${event.type} ${sub.providerSubscriptionId}: unknown product, ignored`);
      return "ignored";
    }
    if (!sub.workspaceId || !/^[0-9a-f-]{36}$/i.test(sub.workspaceId)) {
      log(`[subscription] ${event.type} ${sub.providerSubscriptionId}: no workspace id, ignored`);
      return "ignored";
    }
    const [workspace] = await tx
      .select({ id: workspaces.id, trialEndsAt: workspaces.trialEndsAt, plan: workspaces.plan })
      .from(workspaces)
      .where(eq(workspaces.id, sub.workspaceId))
      .for("update");
    if (!workspace || workspace.plan === "self_host") {
      log(`[subscription] ${event.type} ${sub.providerSubscriptionId}: unknown workspace, ignored`);
      return "ignored";
    }
    const [current] = await tx
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.workspaceId, workspace.id));
    if (
      current &&
      current.providerSubscriptionId === sub.providerSubscriptionId &&
      current.providerUpdatedAt > sub.updatedAt
    ) {
      return "stale";
    }
    // A second subscription for the same studio (a new checkout after the first
    // ended) replaces the stored one only while it grants access or the stored one
    // no longer does, so a late event for an old subscription can't lock the studio.
    if (current && current.providerSubscriptionId !== sub.providerSubscriptionId) {
      if (grantsAccess(current.status) && !grantsAccess(sub.status)) return "stale";
    }

    const wasWritable = decideAccess(config, workspace, current ?? null, now).writable;
    const values = {
      provider: sub.provider,
      providerSubscriptionId: sub.providerSubscriptionId,
      providerCustomerId: sub.providerCustomerId,
      plan: sub.plan.plan,
      interval: sub.plan.interval,
      status: sub.status,
      currentPeriodEnd: sub.currentPeriodEnd,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      providerUpdatedAt: sub.updatedAt,
    };
    if (current) {
      await tx.update(subscriptions).set(values).where(eq(subscriptions.id, current.id));
    } else {
      await tx.insert(subscriptions).values({ workspaceId: workspace.id, ...values });
    }
    const nowWritable = grantsAccess(sub.status) || wasWritable;
    await tx
      .update(workspaces)
      .set({
        plan: sub.plan.plan,
        ...(!wasWritable && nowWritable ? { automationsResumeAt: now } : {}),
      })
      .where(eq(workspaces.id, workspace.id));
    return "applied";
  });
}
