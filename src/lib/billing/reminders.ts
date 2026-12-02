import { and, asc, eq, inArray, isNull, lt, max, sql } from "drizzle-orm";
import {
  clients,
  invoiceLines,
  invoices,
  paymentScheduleItems,
  projects,
  workspaces,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { invoiceReminderEmail } from "@/emails/invoices";
import { recordActivity } from "@/lib/crm/activity";
import type { Mailer } from "@/lib/email";
import { formatEventDate, todayIn } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { refreshInvoiceStatus } from "./invoices";
import { daysBetween, formatInvoiceNumber } from "./schedule";

/** Remind this many days before a payment is due, and again every this many days. */
export const REMINDER_LEAD_DAYS = 3;
export const REMINDER_INTERVAL_DAYS = 3;
export const MAX_REMINDERS = 5;

export type ReminderRun = { checked: number; reminded: number; lateFees: number; failed: number };

/**
 * The invoice reminder job (run by the worker every hour). For each open
 * invoice it refreshes the status (so "overdue" appears on the right day),
 * adds the late fee once if one is set and a payment is late enough, and
 * emails a reminder when a payment is due soon or overdue. Each reminder is
 * claimed with a guarded update first, so two runs never send it twice.
 */
export async function runInvoiceReminders(
  db: AnyDb,
  mailer: Mailer,
  now: Date,
  linkFor: (token: string) => string,
): Promise<ReminderRun> {
  const run: ReminderRun = { checked: 0, reminded: 0, lateFees: 0, failed: 0 };
  const open = await db
    .select({
      invoice: invoices,
      timezone: workspaces.timezone,
      studioName: workspaces.name,
      clientId: clients.id,
      clientName: clients.name,
      clientEmail: clients.email,
    })
    .from(invoices)
    .innerJoin(workspaces, eq(workspaces.id, invoices.workspaceId))
    .innerJoin(
      projects,
      and(eq(projects.workspaceId, invoices.workspaceId), eq(projects.id, invoices.projectId)),
    )
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(inArray(invoices.status, ["sent", "partial", "overdue"]));

  for (const row of open) {
    run.checked++;
    const { invoice } = row;
    const today = todayIn(row.timezone, now);
    try {
      if (await applyLateFee(db, row.invoice, row.clientId, today, now)) run.lateFees++;
      await refreshInvoiceStatus(db, invoice.workspaceId, invoice.id, today);

      const [next] = await db
        .select()
        .from(paymentScheduleItems)
        .where(
          and(
            eq(paymentScheduleItems.workspaceId, invoice.workspaceId),
            eq(paymentScheduleItems.invoiceId, invoice.id),
            eq(paymentScheduleItems.status, "due"),
          ),
        )
        .orderBy(asc(paymentScheduleItems.dueOn), asc(paymentScheduleItems.position))
        .limit(1);
      if (!next || !row.clientEmail) continue;
      if (daysBetween(today, next.dueOn) > REMINDER_LEAD_DAYS) continue;

      const quietSince = new Date(now.getTime() - REMINDER_INTERVAL_DAYS * 86_400_000);
      const claimed = await db
        .update(invoices)
        .set({ lastReminderAt: now, reminderCount: sql`${invoices.reminderCount} + 1` })
        .where(
          and(
            eq(invoices.id, invoice.id),
            lt(invoices.reminderCount, MAX_REMINDERS),
            lt(sql`coalesce(${invoices.lastReminderAt}, ${invoices.sentAt})`, quietSince),
          ),
        )
        .returning({ id: invoices.id });
      if (claimed.length === 0) continue;

      const overdue = next.dueOn < today;
      const email = await invoiceReminderEmail({
        studioName: row.studioName,
        clientName: row.clientName,
        number: formatInvoiceNumber(invoice.number),
        label: next.label,
        amount: formatMoney(next.amount, invoice.currency),
        date: formatEventDate(next.dueOn),
        overdue,
        url: linkFor(invoice.token),
      });
      await mailer.send({ to: row.clientEmail, ...email });
      await recordActivity(db, invoice.workspaceId, {
        clientId: row.clientId,
        projectId: invoice.projectId,
        kind: "invoice_reminder_sent",
        data: { invoiceId: invoice.id, number: formatInvoiceNumber(invoice.number), overdue },
      });
      run.reminded++;
    } catch (error) {
      run.failed++;
      console.error(
        `[reminders] invoice ${invoice.id}:`,
        error instanceof Error ? error.message : error,
      );
    }
  }
  return run;
}

/**
 * Adds the invoice's flat late fee once, as a new line and a new schedule item
 * due today, when an earlier payment is at least `lateFeeAfterDays` late.
 */
async function applyLateFee(
  db: AnyDb,
  invoice: typeof invoices.$inferSelect,
  clientId: string,
  today: string,
  now: Date,
): Promise<boolean> {
  if (!invoice.lateFeeAmount || !invoice.lateFeeAfterDays || invoice.lateFeeAppliedAt) return false;
  const fee = invoice.lateFeeAmount;
  const afterDays = invoice.lateFeeAfterDays;
  return db.transaction(async (tx) => {
    const late = await tx
      .select({ dueOn: paymentScheduleItems.dueOn })
      .from(paymentScheduleItems)
      .where(
        and(
          eq(paymentScheduleItems.workspaceId, invoice.workspaceId),
          eq(paymentScheduleItems.invoiceId, invoice.id),
          eq(paymentScheduleItems.status, "due"),
        ),
      );
    if (!late.some((item) => daysBetween(item.dueOn, today) >= afterDays)) return false;
    const claimed = await tx
      .update(invoices)
      .set({ lateFeeAppliedAt: now })
      .where(and(eq(invoices.id, invoice.id), isNull(invoices.lateFeeAppliedAt)))
      .returning({ id: invoices.id });
    if (claimed.length === 0) return false;
    const [{ lastLine } = { lastLine: 0 }] = await tx
      .select({ lastLine: max(invoiceLines.position) })
      .from(invoiceLines)
      .where(
        and(
          eq(invoiceLines.workspaceId, invoice.workspaceId),
          eq(invoiceLines.invoiceId, invoice.id),
        ),
      );
    const [{ lastItem } = { lastItem: 0 }] = await tx
      .select({ lastItem: max(paymentScheduleItems.position) })
      .from(paymentScheduleItems)
      .where(
        and(
          eq(paymentScheduleItems.workspaceId, invoice.workspaceId),
          eq(paymentScheduleItems.invoiceId, invoice.id),
        ),
      );
    await tx.insert(invoiceLines).values({
      workspaceId: invoice.workspaceId,
      invoiceId: invoice.id,
      position: (lastLine ?? 0) + 1,
      description: "Late fee",
      details: `Added ${afterDays} days after a payment was due.`,
      quantity: 1,
      unitAmount: fee,
    });
    await tx.insert(paymentScheduleItems).values({
      workspaceId: invoice.workspaceId,
      invoiceId: invoice.id,
      position: (lastItem ?? 0) + 1,
      label: "Late fee",
      amount: fee,
      dueOn: today,
    });
    await recordActivity(tx, invoice.workspaceId, {
      clientId,
      projectId: invoice.projectId,
      kind: "late_fee_added",
      data: {
        invoiceId: invoice.id,
        number: formatInvoiceNumber(invoice.number),
        amount: fee,
        currency: invoice.currency,
      },
    });
    return true;
  });
}
