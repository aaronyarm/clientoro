import { and, asc, desc, eq, inArray, max, sql } from "drizzle-orm";
import {
  clients,
  invoiceLines,
  invoices,
  payments,
  paymentScheduleItems,
  projects,
  proposalLines,
  proposals,
  workspaces,
  type Invoice,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "@/lib/crm/activity";
import { isUuid } from "@/lib/crm/validation";
import { workspaceCurrency } from "@/lib/docs/packages";
import type { LineInput } from "@/lib/docs/validation";
import { isPublicToken, newPublicToken } from "@/lib/esign/hash";
import { todayIn } from "@/lib/format";
import type { FieldKey } from "@/lib/crypto";
import type { GatewayFactory } from "@/lib/payments/gateway";
import { sumLines } from "@/lib/money";
import { connectionState, getConnection, studioGateway } from "./connection";
import { buildSchedule, formatInvoiceNumber, invoiceStatusFor } from "./schedule";
import type { InvoiceInput } from "./validation";

export type BillingResult<T> = { ok: true; value: T } | { ok: false; error: string };
type Tx = Parameters<Parameters<AnyDb["transaction"]>[0]>[0];
type Q = AnyDb | Tx;

const OPEN_STATUSES = ["sent", "partial", "overdue"] as const;

async function projectInWorkspace(db: Q, workspaceId: string, projectId: string) {
  if (!isUuid(projectId)) return null;
  const [row] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)));
  return row ?? null;
}

function minusDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

/**
 * Starts a draft invoice for a project. Lines are copied from the latest
 * accepted proposal, if there is one. The balance is due two weeks before the
 * event by default.
 */
export async function createInvoice(db: AnyDb, workspaceId: string, projectId: string) {
  const project = await projectInWorkspace(db, workspaceId, projectId);
  if (!project) return null;
  const [accepted] = await db
    .select()
    .from(proposals)
    .where(
      and(
        eq(proposals.workspaceId, workspaceId),
        eq(proposals.projectId, projectId),
        eq(proposals.status, "accepted"),
      ),
    )
    .orderBy(desc(proposals.respondedAt))
    .limit(1);
  const [ws] = await db
    .select({ timezone: workspaces.timezone })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  const today = todayIn(ws?.timezone ?? "UTC");
  const twoWeeksBefore = project.eventDate ? minusDays(project.eventDate, 14) : null;
  return db.transaction(async (tx) => {
    const [invoice] = await tx
      .insert(invoices)
      .values({
        workspaceId,
        projectId,
        proposalId: accepted?.id ?? null,
        title: project.title,
        currency: accepted?.currency ?? (await workspaceCurrency(tx, workspaceId)),
        token: newPublicToken(),
        balanceDueOn: twoWeeksBefore && twoWeeksBefore > today ? twoWeeksBefore : null,
      })
      .returning();
    if (accepted) {
      const lines = await tx
        .select()
        .from(proposalLines)
        .where(
          and(
            eq(proposalLines.workspaceId, workspaceId),
            eq(proposalLines.proposalId, accepted.id),
          ),
        )
        .orderBy(asc(proposalLines.position));
      if (lines.length > 0) {
        await tx.insert(invoiceLines).values(
          lines.map((line, i) => ({
            workspaceId,
            invoiceId: invoice!.id,
            position: i + 1,
            description: line.description,
            details: line.details,
            quantity: line.quantity,
            unitAmount: line.unitAmount,
          })),
        );
      }
    }
    return invoice!;
  });
}

async function invoiceTotals(db: Q, workspaceId: string, invoiceId: string) {
  const lines = await db
    .select()
    .from(invoiceLines)
    .where(and(eq(invoiceLines.workspaceId, workspaceId), eq(invoiceLines.invoiceId, invoiceId)))
    .orderBy(asc(invoiceLines.position));
  const schedule = await db
    .select()
    .from(paymentScheduleItems)
    .where(
      and(
        eq(paymentScheduleItems.workspaceId, workspaceId),
        eq(paymentScheduleItems.invoiceId, invoiceId),
      ),
    )
    .orderBy(asc(paymentScheduleItems.position));
  const paymentRows = await db
    .select()
    .from(payments)
    .where(and(eq(payments.workspaceId, workspaceId), eq(payments.invoiceId, invoiceId)))
    .orderBy(asc(payments.createdAt));
  const total = sumLines(lines);
  const paidTotal = paymentRows
    .filter((p) => p.status === "succeeded")
    .reduce((sum, p) => sum + p.amount, 0);
  return { lines, schedule, payments: paymentRows, total, paidTotal };
}

export async function getInvoice(db: AnyDb, workspaceId: string, invoiceId: string) {
  if (!isUuid(invoiceId)) return null;
  const [row] = await db
    .select({ invoice: invoices, project: projects, client: clients })
    .from(invoices)
    .innerJoin(
      projects,
      and(eq(projects.workspaceId, invoices.workspaceId), eq(projects.id, invoices.projectId)),
    )
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(and(eq(invoices.workspaceId, workspaceId), eq(invoices.id, invoiceId)));
  if (!row) return null;
  return { ...row, ...(await invoiceTotals(db, workspaceId, invoiceId)) };
}

// Drizzle leaves column names unqualified in a single-table select, where
// "id" inside these subqueries would bind to the inner table. Name the outer
// columns in full.
const outerWorkspace = sql.raw(`"invoices"."workspace_id"`);
const outerId = sql.raw(`"invoices"."id"`);
const totalSql = sql<number>`coalesce((select sum(${invoiceLines.quantity} * ${invoiceLines.unitAmount}) from ${invoiceLines} where ${invoiceLines.workspaceId} = ${outerWorkspace} and ${invoiceLines.invoiceId} = ${outerId}), 0)::int`;
const paidSql = sql<number>`coalesce((select sum(${payments.amount}) from ${payments} where ${payments.workspaceId} = ${outerWorkspace} and ${payments.invoiceId} = ${outerId} and ${payments.status} = 'succeeded'), 0)::int`;

export async function listInvoicesForProject(db: AnyDb, workspaceId: string, projectId: string) {
  if (!isUuid(projectId)) return [];
  return db
    .select({ invoice: invoices, total: totalSql, paid: paidSql })
    .from(invoices)
    .where(and(eq(invoices.workspaceId, workspaceId), eq(invoices.projectId, projectId)))
    .orderBy(desc(invoices.createdAt));
}

/** Every invoice in the workspace, newest first, with client and amounts. */
export async function listInvoices(db: AnyDb, workspaceId: string) {
  return db
    .select({
      invoice: invoices,
      projectTitle: projects.title,
      clientName: clients.name,
      total: totalSql,
      paid: paidSql,
    })
    .from(invoices)
    .innerJoin(
      projects,
      and(eq(projects.workspaceId, invoices.workspaceId), eq(projects.id, invoices.projectId)),
    )
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(eq(invoices.workspaceId, workspaceId))
    .orderBy(desc(invoices.createdAt))
    .limit(200);
}

async function draftFor(db: Q, workspaceId: string, invoiceId: string) {
  if (!isUuid(invoiceId)) return null;
  const [row] = await db
    .select()
    .from(invoices)
    .where(
      and(
        eq(invoices.workspaceId, workspaceId),
        eq(invoices.id, invoiceId),
        eq(invoices.status, "draft"),
      ),
    );
  return row ?? null;
}

export async function updateInvoice(
  db: AnyDb,
  workspaceId: string,
  invoiceId: string,
  input: InvoiceInput,
) {
  const rows = await db
    .update(invoices)
    .set(input)
    .where(
      and(
        eq(invoices.workspaceId, workspaceId),
        eq(invoices.id, invoiceId),
        eq(invoices.status, "draft"),
      ),
    )
    .returning();
  return rows[0] ?? null;
}

export async function addInvoiceLine(
  db: AnyDb,
  workspaceId: string,
  invoiceId: string,
  input: LineInput,
) {
  if (!(await draftFor(db, workspaceId, invoiceId))) return null;
  const [{ last } = { last: 0 }] = await db
    .select({ last: max(invoiceLines.position) })
    .from(invoiceLines)
    .where(and(eq(invoiceLines.workspaceId, workspaceId), eq(invoiceLines.invoiceId, invoiceId)));
  const [line] = await db
    .insert(invoiceLines)
    .values({ workspaceId, invoiceId, position: (last ?? 0) + 1, ...input })
    .returning();
  return line!;
}

export async function removeInvoiceLine(
  db: AnyDb,
  workspaceId: string,
  invoiceId: string,
  lineId: string,
) {
  if (!isUuid(lineId) || !(await draftFor(db, workspaceId, invoiceId))) return false;
  const rows = await db
    .delete(invoiceLines)
    .where(
      and(
        eq(invoiceLines.workspaceId, workspaceId),
        eq(invoiceLines.invoiceId, invoiceId),
        eq(invoiceLines.id, lineId),
      ),
    )
    .returning({ id: invoiceLines.id });
  return rows.length > 0;
}

export async function deleteDraftInvoice(db: AnyDb, workspaceId: string, invoiceId: string) {
  if (!isUuid(invoiceId)) return false;
  const rows = await db
    .delete(invoices)
    .where(
      and(
        eq(invoices.workspaceId, workspaceId),
        eq(invoices.id, invoiceId),
        eq(invoices.status, "draft"),
      ),
    )
    .returning({ id: invoices.id });
  return rows.length > 0;
}

/**
 * Sends a draft: fixes the payment schedule, gives the invoice the next
 * number (taken under a row lock, so two sends never share a number) and
 * marks it sent. The caller emails the client after this returns.
 */
export async function sendInvoice(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  invoiceId: string,
): Promise<
  BillingResult<{
    invoice: Invoice;
    client: typeof clients.$inferSelect;
    studioName: string;
    total: number;
    schedule: (typeof paymentScheduleItems.$inferSelect)[];
  }>
> {
  if (!isUuid(invoiceId)) return { ok: false, error: "Invoice not found." };
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.workspaceId, workspaceId), eq(invoices.id, invoiceId)))
      .for("update");
    if (!locked) return { ok: false, error: "Invoice not found." };
    if (locked.status !== "draft") return { ok: false, error: "This invoice was already sent." };
    const project = (await projectInWorkspace(tx, workspaceId, locked.projectId))!;
    const [client] = await tx
      .select()
      .from(clients)
      .where(and(eq(clients.workspaceId, workspaceId), eq(clients.id, project.clientId)));
    if (!client?.email) {
      return { ok: false, error: "Add an email address for the client before sending." };
    }
    const { total } = await invoiceTotals(tx, workspaceId, invoiceId);
    const [settings] = await tx
      .select({ timezone: workspaces.timezone })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId));
    const issuedOn = todayIn(settings!.timezone);
    const plan = buildSchedule({
      total,
      depositPercent: locked.depositPercent,
      issuedOn,
      balanceDueOn: locked.balanceDueOn,
    });
    if (!plan.ok) return plan;
    const [ws] = await tx
      .update(workspaces)
      .set({ nextInvoiceNumber: sql`${workspaces.nextInvoiceNumber} + 1` })
      .where(eq(workspaces.id, workspaceId))
      .returning({
        number: sql<number>`${workspaces.nextInvoiceNumber} - 1`,
        name: workspaces.name,
      });
    const schedule = await tx
      .insert(paymentScheduleItems)
      .values(plan.items.map((item, i) => ({ workspaceId, invoiceId, position: i + 1, ...item })))
      .returning();
    const [invoice] = await tx
      .update(invoices)
      .set({ status: "sent", number: ws!.number, issuedOn, sentAt: new Date() })
      .where(eq(invoices.id, invoiceId))
      .returning();
    await recordActivity(tx, workspaceId, {
      clientId: client.id,
      projectId: project.id,
      actorId,
      kind: "invoice_sent",
      data: {
        invoiceId,
        number: formatInvoiceNumber(ws!.number),
        total,
        currency: locked.currency,
      },
    });
    return {
      ok: true,
      value: { invoice: invoice!, client, studioName: ws!.name, total, schedule },
    };
  });
}

/** Voids an unpaid invoice. Once money has been received it stays as a record. */
export async function voidInvoice(
  db: AnyDb,
  workspaceId: string,
  actorId: string,
  invoiceId: string,
): Promise<BillingResult<Invoice>> {
  if (!isUuid(invoiceId)) return { ok: false, error: "Invoice not found." };
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.workspaceId, workspaceId), eq(invoices.id, invoiceId)))
      .for("update");
    if (!locked || !(OPEN_STATUSES as readonly string[]).includes(locked.status)) {
      return { ok: false, error: "Only a sent, unpaid invoice can be voided." };
    }
    const [paid] = await tx
      .select({ id: payments.id })
      .from(payments)
      .where(
        and(
          eq(payments.workspaceId, workspaceId),
          eq(payments.invoiceId, invoiceId),
          inArray(payments.status, ["succeeded", "pending"]),
        ),
      )
      .limit(1);
    if (paid) {
      return {
        ok: false,
        error: "A payment was made or is processing on this invoice, so it can't be voided.",
      };
    }
    const [invoice] = await tx
      .update(invoices)
      .set({ status: "void", voidedAt: new Date() })
      .where(eq(invoices.id, invoiceId))
      .returning();
    const project = (await projectInWorkspace(tx, workspaceId, locked.projectId))!;
    await recordActivity(tx, workspaceId, {
      clientId: project.clientId,
      projectId: project.id,
      actorId,
      kind: "invoice_voided",
      data: { invoiceId, number: formatInvoiceNumber(locked.number) },
    });
    return { ok: true, value: invoice! };
  });
}

/** Recomputes and stores an invoice's status from its schedule and payments. */
export async function refreshInvoiceStatus(
  db: Q,
  workspaceId: string,
  invoiceId: string,
  today: string,
) {
  const [invoice] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.workspaceId, workspaceId), eq(invoices.id, invoiceId)));
  if (!invoice || invoice.status === "draft" || invoice.status === "void") return invoice?.status;
  const { total, paidTotal, schedule } = await invoiceTotals(db, workspaceId, invoiceId);
  const status = invoiceStatusFor({ voided: false, total, paidTotal, items: schedule, today });
  if (status !== invoice.status) {
    await db
      .update(invoices)
      .set({ status, paidAt: status === "paid" ? new Date() : invoice.paidAt })
      .where(eq(invoices.id, invoiceId));
  }
  return status;
}

// ---------------------------------------------------------------------------
// Public (client-facing) access by token.
// ---------------------------------------------------------------------------

export async function getInvoiceByToken(db: AnyDb, token: string) {
  if (!isPublicToken(token)) return null;
  const [row] = await db
    .select({
      invoice: invoices,
      project: projects,
      client: clients,
      studio: { name: workspaces.name, timezone: workspaces.timezone },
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
    .where(eq(invoices.token, token));
  if (!row || row.invoice.status === "draft") return null;
  const totals = await invoiceTotals(db, row.invoice.workspaceId, row.invoice.id);
  const connection = await getConnection(db, row.invoice.workspaceId);
  return { ...row, ...totals, canPayOnline: connectionState(connection) === "ready" };
}

/**
 * Opens a Stripe Checkout for one schedule item. The item id comes from the
 * browser, so it must belong to the token's invoice and still be due. Only
 * the webhook marks it paid; coming back from Checkout proves nothing.
 */
export async function startCheckout(
  db: AnyDb,
  factory: GatewayFactory,
  key: FieldKey,
  input: { token: string; itemId: string; successUrl: string; cancelUrl: string; now?: Date },
): Promise<BillingResult<{ url: string }>> {
  const found = await getInvoiceByToken(db, input.token);
  if (!found) return { ok: false, error: "This invoice link isn't valid." };
  const { invoice, client, studio, schedule } = found;
  if (invoice.status === "void") return { ok: false, error: "This invoice was cancelled." };
  const item = schedule.find((s) => s.id === input.itemId);
  if (!item) return { ok: false, error: "Choose a payment from this invoice." };
  if (item.status === "paid")
    return { ok: false, error: "This payment is already made. Thank you." };
  if (item.status === "processing") {
    return { ok: false, error: "This payment is already processing. You don't need to pay again." };
  }
  if (!found.canPayOnline) {
    return {
      ok: false,
      error: `${studio.name} hasn't set up online payments yet. Please contact them to pay.`,
    };
  }
  const gateway = (await studioGateway(db, factory, key, invoice.workspaceId))!;
  const bucket = Math.floor((input.now ?? new Date()).getTime() / 600_000);
  const session = await gateway.createCheckout({
    amount: item.amount,
    currency: invoice.currency,
    description: `${formatInvoiceNumber(invoice.number)}, ${item.label}`,
    customerEmail: client.email,
    successUrl: input.successUrl,
    cancelUrl: input.cancelUrl,
    metadata: {
      clientoro_workspace_id: invoice.workspaceId,
      clientoro_invoice_id: invoice.id,
      clientoro_schedule_item_id: item.id,
    },
    idempotencyKey: `clientoro-checkout-${item.id}-${item.amount}-${bucket}`,
  });
  return { ok: true, value: { url: session.url } };
}
