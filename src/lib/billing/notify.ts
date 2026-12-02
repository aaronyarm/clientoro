import { and, eq } from "drizzle-orm";
import { users, workspaceMembers } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { invoiceSentEmail, paymentReceiptEmail, paymentReceivedEmail } from "@/emails/invoices";
import type { Mailer } from "@/lib/email";
import { formatEventDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { getInvoice } from "./invoices";
import { formatInvoiceNumber } from "./schedule";
import type { WebhookOutcome } from "./webhooks";

async function studioEmails(db: AnyDb, workspaceId: string) {
  const rows = await db
    .select({ email: users.email })
    .from(workspaceMembers)
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.role, "owner")));
  return rows.map((r) => r.email);
}

/** Emails the client the invoice link. Called after the invoice is sent. */
export async function emailInvoice(
  db: AnyDb,
  mailer: Mailer,
  workspaceId: string,
  invoiceId: string,
  studioName: string,
  url: string,
) {
  const detail = await getInvoice(db, workspaceId, invoiceId);
  const first = detail?.schedule[0];
  if (!detail?.client.email || !first) return;
  const email = await invoiceSentEmail({
    studioName,
    clientName: detail.client.name,
    number: formatInvoiceNumber(detail.invoice.number),
    title: detail.invoice.title,
    total: formatMoney(detail.total, detail.invoice.currency),
    firstDue: {
      label: first.label,
      amount: formatMoney(first.amount, detail.invoice.currency),
      date: formatEventDate(first.dueOn),
    },
    url,
  });
  await mailer.send({ to: detail.client.email, ...email });
}

/**
 * After a payment succeeds: a receipt to the client and a note to the studio
 * owners. Runs after the webhook transaction commits; a failure here never
 * undoes the payment.
 */
export async function emailPaymentOutcome(
  db: AnyDb,
  mailer: Mailer,
  outcome: WebhookOutcome,
  linkFor: (token: string) => string,
  studioName: string,
) {
  if (outcome.result !== "payment" || outcome.status !== "succeeded" || !outcome.applied) return;
  const detail = await getInvoice(db, outcome.workspaceId, outcome.invoiceId);
  if (!detail) return;
  const item = detail.schedule.find((s) => s.id === outcome.scheduleItemId);
  const number = formatInvoiceNumber(detail.invoice.number);
  const amount = formatMoney(outcome.amount, detail.invoice.currency);
  const remaining = detail.total - detail.paidTotal;
  const label = item?.label ?? "Payment";
  if (detail.client.email) {
    const receipt = await paymentReceiptEmail({
      studioName,
      clientName: detail.client.name,
      number,
      label,
      amount,
      remaining: remaining > 0 ? formatMoney(remaining, detail.invoice.currency) : null,
      url: linkFor(detail.invoice.token),
    });
    await mailer.send({ to: detail.client.email, ...receipt });
  }
  const owners = await studioEmails(db, outcome.workspaceId);
  if (owners.length > 0) {
    const notice = await paymentReceivedEmail({
      studioName,
      clientName: detail.client.name,
      number,
      label,
      amount,
      paidInFull: remaining <= 0,
    });
    await mailer.send({ to: owners, ...notice });
  }
}
