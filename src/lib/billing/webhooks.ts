import { and, eq } from "drizzle-orm";
import {
  invoices,
  payments,
  paymentScheduleItems,
  projects,
  stripeConnections,
  stripeEvents,
  workspaces,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "@/lib/crm/activity";
import { isUuid } from "@/lib/crm/validation";
import { todayIn } from "@/lib/format";
import type { BillingEvent, CheckoutFields } from "@/lib/payments/gateway";
import { refreshInvoiceStatus } from "./invoices";
import { formatInvoiceNumber } from "./schedule";

type Tx = Parameters<Parameters<AnyDb["transaction"]>[0]>[0];

/** What happened, so the caller can send emails after the transaction commits. */
export type WebhookOutcome =
  | { result: "duplicate" | "ignored" | "rejected"; reason?: string }
  | { result: "account_updated" }
  | {
      result: "payment";
      status: "succeeded" | "pending" | "failed";
      workspaceId: string;
      invoiceId: string;
      scheduleItemId: string;
      amount: number;
      currency: string;
      /** False when the payment did not match its schedule item (recorded, not applied). */
      applied: boolean;
    };

/**
 * Applies one Stripe event, already verified with the signing secret of
 * `workspaceId`'s own webhook endpoint (so it came from that studio's
 * account). The event id is stored in the same
 * transaction as its effects, so a replay changes nothing and a failure rolls
 * back both (Stripe then retries). Payments are also unique by Checkout
 * Session, because "completed" and "async payment succeeded" are different
 * events for the same payment.
 */
export async function applyBillingEvent(
  db: AnyDb,
  workspaceId: string,
  event: BillingEvent,
): Promise<WebhookOutcome> {
  return db.transaction(async (tx) => {
    const fresh = await tx
      .insert(stripeEvents)
      .values({ id: `${workspaceId}:${event.eventId}`, type: event.kind })
      .onConflictDoNothing()
      .returning({ id: stripeEvents.id });
    if (fresh.length === 0) return { result: "duplicate" };

    switch (event.kind) {
      case "ignored":
      case "checkout_expired":
        return { result: "ignored" };
      case "account_updated": {
        await tx
          .update(stripeConnections)
          .set({ chargesEnabled: event.chargesEnabled })
          .where(eq(stripeConnections.workspaceId, workspaceId));
        return { result: "account_updated" };
      }
      case "checkout_completed":
        if (event.paymentStatus === "paid")
          return applyCheckout(tx, workspaceId, event, "succeeded");
        if (event.paymentStatus === "unpaid")
          return applyCheckout(tx, workspaceId, event, "pending");
        return { result: "ignored", reason: `payment_status ${event.paymentStatus}` };
      case "checkout_async":
        return applyCheckout(
          tx,
          workspaceId,
          event,
          event.outcome === "succeeded" ? "succeeded" : "failed",
        );
    }
  });
}

async function applyCheckout(
  tx: Tx,
  endpointWorkspaceId: string,
  event: CheckoutFields,
  status: "succeeded" | "pending" | "failed",
): Promise<WebhookOutcome> {
  const workspaceId = event.metadata.clientoro_workspace_id ?? "";
  const invoiceId = event.metadata.clientoro_invoice_id ?? "";
  const scheduleItemId = event.metadata.clientoro_schedule_item_id ?? "";
  if (![workspaceId, invoiceId, scheduleItemId].every(isUuid)) {
    return { result: "ignored", reason: "not a Clientoro checkout" };
  }
  // Metadata alone is not trusted: the event arrived on this workspace's own
  // endpoint, signed with its secret, so it must name this workspace.
  if (workspaceId !== endpointWorkspaceId) {
    return { result: "rejected", reason: "event is for another workspace" };
  }
  const [item] = await tx
    .select()
    .from(paymentScheduleItems)
    .where(
      and(
        eq(paymentScheduleItems.workspaceId, workspaceId),
        eq(paymentScheduleItems.id, scheduleItemId),
        eq(paymentScheduleItems.invoiceId, invoiceId),
      ),
    )
    .for("update");
  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(and(eq(invoices.workspaceId, workspaceId), eq(invoices.id, invoiceId)));
  if (!item || !invoice) return { result: "rejected", reason: "unknown invoice or payment" };

  const amount = event.amountTotal ?? 0;
  const currency = (event.currency ?? "").toUpperCase();
  if (amount <= 0) return { result: "rejected", reason: "no amount" };
  const matches = amount === item.amount && currency === invoice.currency.toUpperCase();

  const [existing] = await tx
    .select()
    .from(payments)
    .where(eq(payments.stripeCheckoutSessionId, event.sessionId))
    .for("update");
  if (existing?.status === "succeeded") return { result: "duplicate" };
  if (existing && existing.status === status) return { result: "duplicate" };

  const now = new Date();
  if (existing) {
    await tx
      .update(payments)
      .set({
        status,
        stripePaymentIntentId: event.paymentIntentId ?? existing.stripePaymentIntentId,
        method: event.method ?? existing.method,
        succeededAt: status === "succeeded" ? now : null,
      })
      .where(eq(payments.id, existing.id));
  } else {
    await tx.insert(payments).values({
      workspaceId,
      invoiceId,
      scheduleItemId,
      amount,
      currency,
      status,
      method: event.method,
      stripeCheckoutSessionId: event.sessionId,
      stripePaymentIntentId: event.paymentIntentId,
      succeededAt: status === "succeeded" ? now : null,
    });
  }

  // The schedule item moves only for a payment that matches it. A second or
  // mismatched payment is kept as a record for the studio to refund in Stripe.
  const applied = matches && item.status !== "paid";
  if (applied) {
    const itemStatus =
      status === "succeeded" ? "paid" : status === "pending" ? "processing" : "due";
    if (!(status === "failed" && item.status !== "processing")) {
      await tx
        .update(paymentScheduleItems)
        .set({ status: itemStatus, paidAt: status === "succeeded" ? now : null })
        .where(eq(paymentScheduleItems.id, item.id));
    }
  }

  const [ws] = await tx
    .select({ timezone: workspaces.timezone })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  await refreshInvoiceStatus(tx, workspaceId, invoiceId, todayIn(ws!.timezone));

  if (status !== "pending") {
    const [project] = await tx
      .select({ clientId: projects.clientId })
      .from(projects)
      .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, invoice.projectId)));
    await recordActivity(tx, workspaceId, {
      clientId: project!.clientId,
      projectId: invoice.projectId,
      kind: status === "succeeded" ? "payment_received" : "payment_failed",
      data: {
        invoiceId,
        number: formatInvoiceNumber(invoice.number),
        label: item.label,
        amount,
        currency,
        ...(applied ? {} : { unmatched: true }),
      },
    });
  }
  return {
    result: "payment",
    status,
    workspaceId,
    invoiceId,
    scheduleItemId,
    amount,
    currency,
    applied,
  };
}
