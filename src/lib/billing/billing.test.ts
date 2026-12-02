import { randomBytes } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  activityEvents,
  invoices,
  payments,
  paymentScheduleItems,
  stripeConnections,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { decryptField, encryptField, lookupHash, parseEncryptionKey } from "@/lib/crypto";
import { memoryMailer } from "@/lib/email";
import {
  createProposal,
  addCustomLine,
  sendProposal,
  respondToProposal,
} from "@/lib/docs/proposals";
import { memoryGateway, type BillingEvent } from "@/lib/payments/gateway";
import { toBillingEvent, verifyStripeEvent } from "@/lib/payments/stripe";
import { todayIn } from "@/lib/format";
import { createTestDb } from "@/test/db";
import { createClientRow, createProjectRow, createWorkspace } from "@/test/factories";
import {
  connectionForWebhook,
  connectionState,
  connectStripe,
  disconnectStripe,
  getConnection,
  setWebhookSecret,
} from "./connection";
import {
  addInvoiceLine,
  createInvoice,
  deleteDraftInvoice,
  getInvoice,
  getInvoiceByToken,
  sendInvoice,
  startCheckout,
  updateInvoice,
  voidInvoice,
} from "./invoices";
import { runInvoiceReminders } from "./reminders";
import { buildSchedule, invoiceStatusFor } from "./schedule";
import { applyBillingEvent } from "./webhooks";

const key = parseEncryptionKey(randomBytes(32).toString("base64"))!;

describe("payment schedule", () => {
  it("splits deposit and balance so they add up to the total exactly", () => {
    const plan = buildSchedule({
      total: 100_001,
      depositPercent: 33,
      issuedOn: "2026-12-02",
      balanceDueOn: "2027-09-04",
    });
    expect(plan.ok && plan.items).toEqual([
      { label: "Deposit", amount: 33_000, dueOn: "2026-12-02" },
      { label: "Balance", amount: 67_001, dueOn: "2027-09-04" },
    ]);
  });
  it("works in zero-decimal currencies and falls back to one payment", () => {
    const yen = buildSchedule({
      total: 3,
      depositPercent: 25,
      issuedOn: "2026-12-02",
      balanceDueOn: null,
    });
    expect(yen.ok && yen.items).toEqual([
      { label: "Payment in full", amount: 3, dueOn: "2026-12-02" },
    ]);
    const full = buildSchedule({
      total: 5000,
      depositPercent: 0,
      issuedOn: "2026-12-02",
      balanceDueOn: "2027-01-01",
    });
    expect(full.ok && full.items).toEqual([
      { label: "Payment in full", amount: 5000, dueOn: "2027-01-01" },
    ]);
  });
  it("refuses an empty invoice and a balance date in the past", () => {
    expect(
      buildSchedule({ total: 0, depositPercent: 25, issuedOn: "2026-12-02", balanceDueOn: null })
        .ok,
    ).toBe(false);
    expect(
      buildSchedule({
        total: 10,
        depositPercent: 25,
        issuedOn: "2026-12-02",
        balanceDueOn: "2026-12-01",
      }).ok,
    ).toBe(false);
  });
  it("shows overdue over partial", () => {
    const items = [
      { status: "paid" as const, dueOn: "2026-11-01" },
      { status: "due" as const, dueOn: "2026-11-20" },
    ];
    expect(
      invoiceStatusFor({ voided: false, total: 10, paidTotal: 3, items, today: "2026-12-02" }),
    ).toBe("overdue");
    expect(
      invoiceStatusFor({ voided: false, total: 10, paidTotal: 3, items, today: "2026-11-15" }),
    ).toBe("partial");
    expect(
      invoiceStatusFor({ voided: false, total: 10, paidTotal: 10, items, today: "2026-12-02" }),
    ).toBe("paid");
  });
});

describe("field encryption", () => {
  it("round-trips, detects tampering and gives a stable lookup hash", () => {
    const sealed = encryptField(key, "acct_1Abc");
    expect(sealed).not.toContain("acct_1Abc");
    expect(decryptField(key, sealed)).toBe("acct_1Abc");
    // Flip one bit of the ciphertext itself, so the change is never a no-op.
    const raw = Buffer.from(sealed.slice(3), "base64url");
    raw[raw.length - 1]! ^= 0x01;
    const flipped = `v1.${raw.toString("base64url")}`;
    expect(() => decryptField(key, flipped)).toThrow();
    expect(lookupHash(key, "acct_1Abc")).toBe(lookupHash(key, "acct_1Abc"));
    expect(parseEncryptionKey("change-me")).toBeNull();
    expect(parseEncryptionKey("c2hvcnQ=")).toBeNull();
    expect(parseEncryptionKey("ab".repeat(32))).not.toBeNull();
  });
});

describe("Stripe webhook parsing", () => {
  it("accepts only a valid signature and maps Checkout events", () => {
    const payload = JSON.stringify({
      id: "evt_1",
      object: "event",
      type: "checkout.session.completed",
      account: "acct_9",
      data: {
        object: {
          id: "cs_1",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 2500,
          currency: "gbp",
          payment_intent: "pi_1",
          payment_method_types: ["card"],
          metadata: { clientoro_invoice_id: "x" },
        },
      },
    });
    const secret = "whsec_unit_test_only";
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret });
    expect(verifyStripeEvent(payload, header, ["whsec_other", secret])).not.toBeNull();
    expect(verifyStripeEvent(payload, header, ["whsec_other"])).toBeNull();
    expect(verifyStripeEvent(payload.replace("2500", "1"), header, [secret])).toBeNull();
    expect(verifyStripeEvent(payload, null, [secret])).toBeNull();
    const event = toBillingEvent(verifyStripeEvent(payload, header, [secret])!);
    expect(event).toMatchObject({
      kind: "checkout_completed",
      paymentStatus: "paid",
      sessionId: "cs_1",
      amountTotal: 2500,
      currency: "gbp",
      paymentIntentId: "pi_1",
      method: "card",
    });
  });
});

let db: AnyDb;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

let eventSeq = 0;
const URLS = { successUrl: "https://app.test/ok", cancelUrl: "https://app.test/cancel" };

async function connectedStudio(currency = "USD") {
  const { workspace, user } = await createWorkspace(db, { currency, name: "Northlight Studio" });
  const client = await createClientRow(db, workspace.id, {
    name: "Harriet Vale",
    email: "harriet@example.com",
  });
  const project = await createProjectRow(db, workspace.id, client.id, {
    title: "Vale wedding",
    eventDate: "2027-09-18",
  });
  const pay = memoryGateway();
  const secretKey = `sk_test_${workspace.id.replaceAll("-", "")}`;
  const connected = await connectStripe(db, pay.factory, key, workspace.id, {
    secretKey,
    webhookSecret: null,
    webhookUrl: (t) => `https://app.test/api/stripe/webhook/${t}`,
  });
  if (!connected.ok || connected.state !== "ready") throw new Error("connect failed");
  return { workspace, user, client, project, pay, secretKey };
}

async function sentInvoice(
  s: Awaited<ReturnType<typeof connectedStudio>>,
  total = 400_000,
  depositPercent = 25,
) {
  const invoice = (await createInvoice(db, s.workspace.id, s.project.id))!;
  await addInvoiceLine(db, s.workspace.id, invoice.id, {
    description: "Full-day coverage",
    details: null,
    quantity: 1,
    unitAmount: total,
  });
  if (depositPercent !== 25) {
    await updateInvoice(db, s.workspace.id, invoice.id, {
      title: invoice.title,
      message: null,
      depositPercent,
      balanceDueOn: null,
      lateFeeAmount: null,
      lateFeeAfterDays: null,
    });
  }
  const sent = await sendInvoice(db, s.workspace.id, s.user.id, invoice.id);
  if (!sent.ok) throw new Error(sent.error);
  return sent.value;
}

function checkoutEvent(
  s: { workspace: { id: string } },
  invoiceId: string,
  item: { id: string; amount: number },
  extra: Partial<Extract<BillingEvent, { kind: "checkout_completed" }>> = {},
): Extract<BillingEvent, { kind: "checkout_completed" }> {
  return {
    kind: "checkout_completed",
    paymentStatus: "paid",
    eventId: `evt_${++eventSeq}`,
    sessionId: `cs_${eventSeq}`,
    amountTotal: item.amount,
    currency: "usd",
    paymentIntentId: `pi_${eventSeq}`,
    method: "card",
    metadata: {
      clientoro_workspace_id: s.workspace.id,
      clientoro_invoice_id: invoiceId,
      clientoro_schedule_item_id: item.id,
    },
    ...extra,
  };
}

const paymentCount = async (invoiceId: string) =>
  (await db.select().from(payments).where(eq(payments.invoiceId, invoiceId))).length;

describe("Stripe connection", () => {
  it("checks the studio's key, stores secrets encrypted and registers a webhook", async () => {
    const { workspace } = await createWorkspace(db);
    const pay = memoryGateway();
    const webhookUrl = (t: string) => `https://app.test/api/stripe/webhook/${t}`;
    expect(connectionState(await getConnection(db, workspace.id))).toBe("not_connected");
    for (const bad of ["pk_test_abcdefgh", "nonsense", ""]) {
      const result = await connectStripe(db, pay.factory, key, workspace.id, {
        secretKey: bad,
        webhookSecret: null,
        webhookUrl,
      });
      expect(result).toMatchObject({ ok: false, field: "secretKey" });
    }
    const secretKey = "sk_test_studio_owned_key";
    const result = await connectStripe(db, pay.factory, key, workspace.id, {
      secretKey,
      webhookSecret: null,
      webhookUrl,
    });
    expect(result).toEqual({ ok: true, state: "ready", livemode: false });
    const row = (await getConnection(db, workspace.id))!;
    expect(row.secretKeyEncrypted).not.toContain(secretKey);
    expect(row.accountIdEncrypted).not.toContain("acct_");
    expect(decryptField(key, row.secretKeyEncrypted)).toBe(secretKey);
    expect(pay.endpoints).toHaveLength(1);
    expect(pay.endpoints[0]!.url).toBe(webhookUrl(row.webhookToken));
    const forWebhook = (await connectionForWebhook(db, key, row.webhookToken))!;
    expect(forWebhook).toEqual({ workspaceId: workspace.id, secret: pay.endpoints[0]!.secret });

    // Reconnecting keeps the same webhook URL and replaces the endpoint.
    await connectStripe(db, pay.factory, key, workspace.id, {
      secretKey,
      webhookSecret: null,
      webhookUrl,
    });
    expect(pay.endpoints).toHaveLength(1);
    expect((await getConnection(db, workspace.id))!.webhookToken).toBe(row.webhookToken);

    // account.updated arriving on this endpoint updates the state.
    await applyBillingEvent(db, workspace.id, {
      kind: "account_updated",
      eventId: `evt_acct_${++eventSeq}`,
      chargesEnabled: false,
    });
    expect(connectionState(await getConnection(db, workspace.id))).toBe("needs_webhook");

    await disconnectStripe(db, pay.factory, key, workspace.id);
    expect(await getConnection(db, workspace.id)).toBeNull();
    expect(pay.endpoints).toHaveLength(0);
  });

  it("falls back to a hand-made webhook when the key can't create one", async () => {
    const { workspace } = await createWorkspace(db);
    const pay = memoryGateway();
    const factory: typeof pay.factory = (k) => ({
      ...pay.factory(k),
      createWebhookEndpoint: async () => {
        throw new Error("permission denied");
      },
    });
    const result = await connectStripe(db, factory, key, workspace.id, {
      secretKey: "rk_live_restricted_key",
      webhookSecret: null,
      webhookUrl: (t) => t,
    });
    expect(result).toEqual({ ok: true, state: "needs_webhook", livemode: true });
    expect((await setWebhookSecret(db, key, workspace.id, "nope")).ok).toBe(false);
    expect((await setWebhookSecret(db, key, workspace.id, "whsec_from_dashboard")).ok).toBe(true);
    expect(connectionState(await getConnection(db, workspace.id))).toBe("ready");
  });

  it("gives a clear message, not an error, when the studio has no Stripe connection", async () => {
    const { workspace, user } = await createWorkspace(db, { name: "Unplugged Studio" });
    const client = await createClientRow(db, workspace.id, { email: "c@example.com" });
    const project = await createProjectRow(db, workspace.id, client.id);
    const invoice = (await createInvoice(db, workspace.id, project.id))!;
    await addInvoiceLine(db, workspace.id, invoice.id, {
      description: "Session",
      details: null,
      quantity: 1,
      unitAmount: 900,
    });
    const sent = await sendInvoice(db, workspace.id, user.id, invoice.id);
    expect(sent.ok).toBe(true);
    const page = (await getInvoiceByToken(db, invoice.token))!;
    expect(page.canPayOnline).toBe(false);
    const result = await startCheckout(db, memoryGateway().factory, key, {
      token: invoice.token,
      itemId: page.schedule[0]!.id,
      ...URLS,
    });
    expect(result).toEqual({
      ok: false,
      error: expect.stringContaining("hasn't set up online payments"),
    });
  });
});

describe("invoices and payments", () => {
  it("copies lines from the accepted proposal and numbers invoices in order", async () => {
    const s = await connectedStudio();
    const proposal = (await createProposal(db, s.workspace.id, s.project.id))!;
    await addCustomLine(db, s.workspace.id, proposal.id, {
      description: "Engagement shoot",
      details: null,
      quantity: 1,
      unitAmount: 60_000,
    });
    await sendProposal(db, s.workspace.id, s.user.id, proposal.id);
    await respondToProposal(db, proposal.token, "accepted");
    const invoice = (await createInvoice(db, s.workspace.id, s.project.id))!;
    const detail = (await getInvoice(db, s.workspace.id, invoice.id))!;
    expect(detail.lines.map((l) => l.description)).toEqual(["Engagement shoot"]);
    expect(detail.total).toBe(60_000);
    expect(invoice.balanceDueOn).toBe("2027-09-04");
    const first = await sendInvoice(db, s.workspace.id, s.user.id, invoice.id);
    const second = await sentInvoice(s);
    expect(first.ok && first.value.invoice.number).toBe(1);
    expect(second.invoice.number).toBe(2);
    expect((await sendInvoice(db, s.workspace.id, s.user.id, invoice.id)).ok).toBe(false);
  });

  it("deposit makes the invoice partial, the balance makes it paid, and replays change nothing", async () => {
    const s = await connectedStudio();
    const { invoice, schedule } = await sentInvoice(s, 400_001);
    const [deposit, balance] = schedule;
    expect(deposit!.amount + balance!.amount).toBe(400_001);

    const checkout = await startCheckout(db, s.pay.factory, key, {
      token: invoice.token,
      itemId: deposit!.id,
      ...URLS,
    });
    expect(checkout.ok).toBe(true);
    const request = s.pay.checkouts.at(-1)!;
    expect(request).toMatchObject({
      key: s.secretKey,
      amount: deposit!.amount,
      currency: "USD",
    });
    expect(request.metadata.clientoro_schedule_item_id).toBe(deposit!.id);

    const paid = checkoutEvent(s, invoice.id, deposit!);
    expect(await applyBillingEvent(db, s.workspace.id, paid)).toMatchObject({
      result: "payment",
      status: "succeeded",
      applied: true,
    });
    let detail = (await getInvoice(db, s.workspace.id, invoice.id))!;
    expect(detail.invoice.status).toBe("partial");
    expect(detail.schedule[0]!.status).toBe("paid");
    expect(detail.paidTotal).toBe(deposit!.amount);

    // The same event again, and a different event for the same Checkout Session.
    expect(await applyBillingEvent(db, s.workspace.id, paid)).toEqual({ result: "duplicate" });
    expect(
      await applyBillingEvent(db, s.workspace.id, {
        ...paid,
        kind: "checkout_async",
        outcome: "succeeded",
        eventId: `evt_${++eventSeq}`,
      }),
    ).toEqual({ result: "duplicate" });
    expect(await paymentCount(invoice.id)).toBe(1);

    // A paid item can't be checked out again.
    expect(
      await startCheckout(db, s.pay.factory, key, {
        token: invoice.token,
        itemId: deposit!.id,
        ...URLS,
      }),
    ).toMatchObject({ ok: false });

    await applyBillingEvent(db, s.workspace.id, checkoutEvent(s, invoice.id, balance!));
    detail = (await getInvoice(db, s.workspace.id, invoice.id))!;
    expect(detail.invoice.status).toBe("paid");
    expect(detail.invoice.paidAt).not.toBeNull();
    expect(detail.paidTotal).toBe(400_001);
    const kinds = (
      await db
        .select({ kind: activityEvents.kind })
        .from(activityEvents)
        .where(eq(activityEvents.projectId, s.project.id))
    ).map((r) => r.kind);
    expect(kinds.filter((k) => k === "payment_received")).toHaveLength(2);
  });

  it("rejects events for another workspace or another invoice's item", async () => {
    const s = await connectedStudio();
    const { invoice, schedule } = await sentInvoice(s);
    const other = await connectedStudio();
    const { invoice: otherInvoice, schedule: otherSchedule } = await sentInvoice(other);

    // An event on this studio's endpoint that names another workspace.
    expect(
      await applyBillingEvent(
        db,
        s.workspace.id,
        checkoutEvent(other, otherInvoice.id, otherSchedule[0]!),
      ),
    ).toMatchObject({ result: "rejected" });
    expect(
      await applyBillingEvent(db, s.workspace.id, checkoutEvent(s, invoice.id, otherSchedule[0]!)),
    ).toMatchObject({ result: "rejected" });
    expect(await paymentCount(invoice.id)).toBe(0);

    // The browser can't pick another invoice's schedule item.
    expect(
      await startCheckout(db, s.pay.factory, key, {
        token: invoice.token,
        itemId: otherSchedule[0]!.id,
        ...URLS,
      }),
    ).toMatchObject({ ok: false });
    // Nor can another workspace read this invoice.
    expect(await getInvoice(db, other.workspace.id, invoice.id)).toBeNull();
    expect(otherInvoice.id).not.toBe(invoice.id);
  });

  it("keeps a bank payment processing until it clears, and reopens it if it fails", async () => {
    const s = await connectedStudio();
    const { invoice, schedule } = await sentInvoice(s);
    const deposit = schedule[0]!;
    const completed = checkoutEvent(s, invoice.id, deposit, {
      paymentStatus: "unpaid",
      method: "us_bank_account",
    });
    expect(await applyBillingEvent(db, s.workspace.id, completed)).toMatchObject({
      status: "pending",
    });
    let detail = (await getInvoice(db, s.workspace.id, invoice.id))!;
    expect(detail.schedule[0]!.status).toBe("processing");
    expect(detail.invoice.status).toBe("sent");
    expect(
      await startCheckout(db, s.pay.factory, key, {
        token: invoice.token,
        itemId: deposit.id,
        ...URLS,
      }),
    ).toMatchObject({
      ok: false,
      error: expect.stringContaining("processing"),
    });

    await applyBillingEvent(db, s.workspace.id, {
      ...completed,
      kind: "checkout_async",
      outcome: "failed",
      eventId: `evt_${++eventSeq}`,
    });
    detail = (await getInvoice(db, s.workspace.id, invoice.id))!;
    expect(detail.schedule[0]!.status).toBe("due");
    expect(detail.payments[0]!.status).toBe("failed");

    const retry = checkoutEvent(s, invoice.id, deposit, { paymentStatus: "unpaid" });
    await applyBillingEvent(db, s.workspace.id, retry);
    await applyBillingEvent(db, s.workspace.id, {
      ...retry,
      kind: "checkout_async",
      outcome: "succeeded",
      eventId: `evt_${++eventSeq}`,
    });
    detail = (await getInvoice(db, s.workspace.id, invoice.id))!;
    expect(detail.schedule[0]!.status).toBe("paid");
    expect(detail.invoice.status).toBe("partial");
  });

  it("records a second payment for a paid item without applying it", async () => {
    const s = await connectedStudio();
    const { invoice, schedule } = await sentInvoice(s);
    await applyBillingEvent(db, s.workspace.id, checkoutEvent(s, invoice.id, schedule[0]!));
    const again = await applyBillingEvent(
      db,
      s.workspace.id,
      checkoutEvent(s, invoice.id, schedule[0]!),
    );
    expect(again).toMatchObject({ result: "payment", applied: false });
    const wrongAmount = await applyBillingEvent(
      db,
      s.workspace.id,
      checkoutEvent(s, invoice.id, schedule[1]!, { amountTotal: 1 }),
    );
    expect(wrongAmount).toMatchObject({ result: "payment", applied: false });
    const detail = (await getInvoice(db, s.workspace.id, invoice.id))!;
    expect(detail.payments).toHaveLength(3);
    expect(detail.schedule[1]!.status).toBe("due");
  });

  it("voids only unpaid invoices and protects payments and sent invoices", async () => {
    const s = await connectedStudio();
    const unpaid = await sentInvoice(s);
    expect((await voidInvoice(db, s.workspace.id, s.user.id, unpaid.invoice.id)).ok).toBe(true);
    expect((await getInvoiceByToken(db, unpaid.invoice.token))!.invoice.status).toBe("void");

    const paid = await sentInvoice(s);
    await applyBillingEvent(
      db,
      s.workspace.id,
      checkoutEvent(s, paid.invoice.id, paid.schedule[0]!),
    );
    expect((await voidInvoice(db, s.workspace.id, s.user.id, paid.invoice.id)).ok).toBe(false);
    expect(await deleteDraftInvoice(db, s.workspace.id, paid.invoice.id)).toBe(false);
    await expect(
      db.delete(payments).where(eq(payments.invoiceId, paid.invoice.id)),
    ).rejects.toThrow();
    await expect(
      db.update(payments).set({ amount: 1 }).where(eq(payments.invoiceId, paid.invoice.id)),
    ).rejects.toThrow();
    await expect(db.delete(invoices).where(eq(invoices.id, paid.invoice.id))).rejects.toThrow();
  });
});

describe("invoice reminders", () => {
  it("marks a late balance overdue, adds the late fee once and reminds once per interval", async () => {
    const s = await connectedStudio();
    const invoice = (await createInvoice(db, s.workspace.id, s.project.id))!;
    await addInvoiceLine(db, s.workspace.id, invoice.id, {
      description: "Coverage",
      details: null,
      quantity: 1,
      unitAmount: 100_000,
    });
    await updateInvoice(db, s.workspace.id, invoice.id, {
      title: invoice.title,
      message: null,
      depositPercent: 25,
      balanceDueOn: null,
      lateFeeAmount: 5_000,
      lateFeeAfterDays: 7,
    });
    const sent = await sendInvoice(db, s.workspace.id, s.user.id, invoice.id);
    if (!sent.ok) throw new Error(sent.error);
    await applyBillingEvent(
      db,
      s.workspace.id,
      checkoutEvent(s, invoice.id, sent.value.schedule[0]!),
    );
    // Pretend the invoice went out a month ago with the balance due ten days ago.
    const now = new Date();
    const today = todayIn("UTC", now);
    const tenDaysAgo = new Date(now.getTime() - 10 * 86_400_000).toISOString().slice(0, 10);
    await db
      .update(invoices)
      .set({ sentAt: new Date(now.getTime() - 30 * 86_400_000) })
      .where(eq(invoices.id, invoice.id));
    await db
      .update(paymentScheduleItems)
      .set({ dueOn: tenDaysAgo })
      .where(
        and(
          eq(paymentScheduleItems.invoiceId, invoice.id),
          eq(paymentScheduleItems.label, "Balance"),
        ),
      );

    const mailer = memoryMailer();
    const link = (token: string) => `https://app.test/p/invoice/${token}`;
    const mine = () => mailer.sent.filter((m) => m.text.includes(invoice.token));

    // A read-only cloud studio: no reminder and no late fee while paused.
    const paused = await runInvoiceReminders(db, mailer, now, link, new Set([s.workspace.id]));
    expect(paused).toMatchObject({ reminded: 0, lateFees: 0, failed: 0 });
    expect(mine()).toHaveLength(0);
    expect((await getInvoice(db, s.workspace.id, invoice.id))!.total).toBe(100_000);

    const first = await runInvoiceReminders(db, mailer, now, link);
    expect(first.failed).toBe(0);
    expect(mine()).toHaveLength(1);
    expect(mine()[0]!.subject).toMatch(/^Overdue: INV-/);

    const detail = (await getInvoice(db, s.workspace.id, invoice.id))!;
    expect(detail.invoice.status).toBe("overdue");
    expect(detail.lines.map((l) => l.description)).toContain("Late fee");
    expect(detail.total).toBe(105_000);
    expect(detail.schedule.at(-1)).toMatchObject({
      label: "Late fee",
      amount: 5_000,
      dueOn: today,
    });

    await runInvoiceReminders(db, mailer, new Date(now.getTime() + 60_000), link);
    expect(mine()).toHaveLength(1);
    const fees = (await getInvoice(db, s.workspace.id, invoice.id))!.lines.filter(
      (l) => l.description === "Late fee",
    );
    expect(fees).toHaveLength(1);

    const later = await runInvoiceReminders(
      db,
      mailer,
      new Date(now.getTime() + 4 * 86_400_000),
      link,
    );
    expect(later.failed).toBe(0);
    expect(mine()).toHaveLength(2);
  });

  it("does not remind about an invoice that was just sent", async () => {
    const s = await connectedStudio();
    const { invoice } = await sentInvoice(s);
    const mailer = memoryMailer();
    await runInvoiceReminders(db, mailer, new Date(), (t) => t);
    expect(mailer.sent.filter((m) => m.text.includes(invoice.token))).toHaveLength(0);
    const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(stripeConnections);
    expect(row!.count).toBeGreaterThan(0);
  });
});
