import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { accounts, users, workspaceMembers, workspaces } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { applyBillingEvent } from "@/lib/billing/webhooks";
import { createInvoice, sendInvoice } from "@/lib/billing/invoices";
import { createClient } from "@/lib/crm/clients";
import { addNote } from "@/lib/crm/notes";
import { createProject } from "@/lib/crm/projects";
import { clientInputSchema, projectInputSchema } from "@/lib/crm/validation";
import { createContractTemplate } from "@/lib/docs/contract-templates";
import { createContract, sendContract, signContract, type BuildPdf } from "@/lib/docs/contracts";
import { createPackage } from "@/lib/docs/packages";
import {
  addPackageLine,
  createProposal,
  respondToProposal,
  sendProposal,
} from "@/lib/docs/proposals";
import type { Mailer } from "@/lib/email";
import { createForm } from "@/lib/forms/forms";
import { sendQuestionnaire } from "@/lib/forms/questionnaires";
import { createBookingLink } from "@/lib/scheduling/bookings";
import type { Storage } from "@/lib/storage";
import { processRun, startRuns } from "@/lib/workflows/engine";
import { ensureDefaultWorkflows } from "@/lib/workflows/workflows";
import { workflowRuns } from "@/db/schema";

/**
 * Demo data for a throwaway instance: "Northlight Studio", a wedding and
 * portrait photographer in London. Every person and address is invented, every
 * email is @example.com, and the signer's IP is from a documentation range.
 *
 * Everything goes through the same data functions the app uses, so triggers on
 * signed contracts and payments hold and the rows look like real use. Nothing
 * is emailed: data functions never send, and the workflow engine gets a mailer
 * that refuses.
 */

export const DEMO_EMAIL = "demo@example.com";
export const DEMO_STUDIO = "Northlight Studio";
export const DEMO_SLUG = "northlight-studio";
export const MIN_DEMO_PASSWORD = 12;

export type SeedOptions = {
  storage: Storage;
  buildPdf: BuildPdf;
  password: string | undefined;
  deployment: "self_host" | "cloud";
  now?: Date;
  url?: (path: string) => string;
};

export type SeedResult =
  | { status: "created"; workspaceId: string; userId: string }
  | { status: "exists"; workspaceId: string }
  | { status: "refused"; reason: string };

const refusingMailer: Mailer = {
  async send() {
    throw new Error("The demo seed never sends email.");
  },
};

const DAY = 86_400_000;
const dateIn = (now: Date, days: number) =>
  new Date(now.getTime() + days * DAY).toISOString().slice(0, 10);

const CLIENTS = [
  { name: "Imogen Hartwell", email: "imogen.hartwell@example.com", phone: "020 7946 0101" },
  { name: "Tobias Wrenfield", email: "tobias.wrenfield@example.com", phone: "020 7946 0102" },
  { name: "Priya Castellane", email: "priya.castellane@example.com", phone: "020 7946 0103" },
  { name: "Felix Ashdown", email: "felix.ashdown@example.com", phone: null },
  { name: "Maren Holloway", email: "maren.holloway@example.com", phone: "020 7946 0105" },
  { name: "Olu Adeyemi-Clarke", email: "olu.adeyemi@example.com", phone: null },
  { name: "Saskia Brennard", email: "saskia.brennard@example.com", phone: "020 7946 0107" },
  { name: "Rowan Petrakis", email: "rowan.petrakis@example.com", phone: null },
] as const;

const WEDDING_CONTRACT = `Wedding photography agreement

This agreement is between {{studio.name}} ("the studio") and {{client.name}} ("the client") for {{project.title}} on {{project.event_date}}.

1. Coverage. The studio will photograph the day as described in the accepted proposal: {{package.name}}.

2. Fee and payments. The total fee is {{proposal.total}}. A deposit is due on signing and reserves the date. The balance is due before the wedding, as shown on the invoice.

3. Images. The studio will deliver an online gallery of edited images within eight weeks of the wedding. The studio keeps copyright and gives the client a personal licence to print and share the images.

4. Cancellation. The deposit is not refundable if the client cancels. If the studio cannot attend, it will find a replacement photographer or refund every payment.

5. Liability. The studio's liability is limited to the fees paid under this agreement.

Signed on {{today}}.`;

const PORTRAIT_CONTRACT = `Portrait session agreement

This agreement is between {{studio.name}} and {{client.name}} for {{project.title}} on {{project.event_date}}.

1. Session. Up to two hours at one location agreed in advance.

2. Fee. {{proposal.total}}, paid in full before the session.

3. Images. A gallery of at least 40 edited images within three weeks. The studio keeps copyright; the client may print and share the images for personal use.

4. Rescheduling. The session can be moved once, free, with 48 hours' notice.

Signed on {{today}}.`;

/** Creates the demo studio once. Running it again finds it and changes nothing. */
export async function seedDemo(db: AnyDb, options: SeedOptions): Promise<SeedResult> {
  if (options.deployment === "cloud") {
    return { status: "refused", reason: "The demo seed is for self-hosted instances, not cloud." };
  }
  const [existing] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.slug, DEMO_SLUG));
  if (existing) return { status: "exists", workspaceId: existing.id };
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, DEMO_EMAIL));
  if (taken) return { status: "refused", reason: `A user with ${DEMO_EMAIL} already exists.` };

  const password = options.password ?? "";
  if (password.length < MIN_DEMO_PASSWORD || password.startsWith("change-me")) {
    return {
      status: "refused",
      reason: `Set DEMO_PASSWORD in .env to a password of at least ${MIN_DEMO_PASSWORD} characters.`,
    };
  }

  const now = options.now ?? new Date();
  const today = dateIn(now, 0);
  const passwordHash = await hashPassword(password);

  // One transaction: if any step fails (storage, PDF, a bug), nothing is kept,
  // so "already exists" always means a complete demo and a rerun can try again.
  return db.transaction((tx) => buildDemo(tx, options, passwordHash, now, today));
}

async function buildDemo(
  db: AnyDb,
  options: SeedOptions,
  passwordHash: string,
  now: Date,
  today: string,
): Promise<SeedResult> {
  // The owner, the workspace and the login, in one go.
  const { workspace, user } = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ name: "Demo Owner", email: DEMO_EMAIL, emailVerified: true })
      .returning();
    await tx.insert(accounts).values({
      userId: user!.id,
      accountId: user!.id,
      providerId: "credential",
      password: passwordHash,
    });
    const [workspace] = await tx
      .insert(workspaces)
      .values({
        name: DEMO_STUDIO,
        slug: DEMO_SLUG,
        timezone: "Europe/London",
        currency: "GBP",
        country: "GB",
        taxLabel: "VAT",
        taxId: "GB000000000",
        plan: "self_host",
      })
      .returning();
    await tx
      .insert(workspaceMembers)
      .values({ workspaceId: workspace!.id, userId: user!.id, role: "owner" });
    return { workspace: workspace!, user: user! };
  });
  const ws = workspace.id;
  const actor = user.id;

  // Workflows exist from the start (as on any studio), switched on ten minutes
  // ago so the invoice below starts the reminder run. Activity rows carry the
  // database clock, so the workflow steps use the real time, not \`now\`.
  await ensureDefaultWorkflows(db, ws, new Date(Date.now() - 10 * 60_000));

  const clients = [];
  for (const c of CLIENTS) {
    const client = await createClient(
      db,
      ws,
      actor,
      clientInputSchema.parse({ name: c.name, email: c.email, phone: c.phone ?? "" }),
    );
    clients.push(client);
  }
  const [imogen, tobias, priya, felix, maren, olu] = clients as [
    (typeof clients)[number],
    ...(typeof clients)[number][],
  ];

  const project = async (clientId: string, title: string, days: number | null, stage: string) => {
    const p = await createProject(
      db,
      ws,
      actor,
      clientId,
      projectInputSchema.parse({
        title,
        eventDate: days === null ? "" : dateIn(now, days),
        stage,
      }),
    );
    if (!p) throw new Error(`Couldn't create ${title}.`);
    return p;
  };

  // Six projects across the pipeline.
  const hartwell = await project(imogen.id, "Hartwell and Okoye wedding", 240, "proposal");
  await project(tobias!.id, "Wrenfield family portraits", 45, "inquiry");
  await project(priya!.id, "Castellane engagement shoot", 75, "inquiry");
  const ashdown = await project(felix!.id, "Ashdown wedding", 160, "proposal");
  await project(maren!.id, "Holloway studio headshots", 20, "booked");
  await project(olu!.id, "Adeyemi-Clarke christening", -30, "delivered");

  await addNote(
    db,
    ws,
    actor,
    { clientId: imogen.id, projectId: hartwell.id },
    "Ceremony at a riverside venue in Richmond, reception in a marquee. Wants mostly candid coverage and one family group list.",
  );

  // Packages, priced in pence.
  const fullDay = await createPackage(db, ws, {
    name: "Full wedding day",
    description:
      "Ten hours of coverage from preparations to the first dance, with a second shooter for the ceremony. Online gallery of around 600 edited images.",
    priceAmount: 280_000,
  });
  await createPackage(db, ws, {
    name: "Portrait session",
    description: "Up to two hours at one location, with at least 40 edited images.",
    priceAmount: 45_000,
  });

  // Hartwell: proposal accepted, contract signed, deposit paid.
  const proposal = await createProposal(db, ws, hartwell.id);
  if (!proposal) throw new Error("Couldn't create the proposal.");
  await addPackageLine(db, ws, proposal.id, fullDay!.id);
  const sentProposal = await sendProposal(db, ws, actor, proposal.id);
  if (!sentProposal.ok) throw new Error(sentProposal.error);
  const accepted = await respondToProposal(db, proposal.token, "accepted");
  if (!accepted.ok) throw new Error(accepted.error);

  const wedding = await createContractTemplate(db, ws, {
    name: "Wedding contract",
    body: WEDDING_CONTRACT,
  });
  await createContractTemplate(db, ws, { name: "Portrait contract", body: PORTRAIT_CONTRACT });

  const contract = await createContract(db, ws, hartwell.id, wedding.id);
  if (!contract) throw new Error("Couldn't create the contract.");
  const sentContract = await sendContract(db, ws, actor, contract.id, today);
  if (!sentContract.ok) throw new Error(sentContract.error);
  const signed = await signContract(db, options.storage, options.buildPdf, {
    token: contract.token,
    signerName: imogen.name,
    method: "typed",
    imagePng: null,
    consent: true,
    ipAddress: "198.51.100.24",
    userAgent: "Demo data (no real signer)",
    now,
  });
  if (!signed.ok) throw new Error(signed.error);

  const invoice = await createInvoice(db, ws, hartwell.id);
  if (!invoice) throw new Error("Couldn't create the invoice.");
  const sentInvoice = await sendInvoice(db, ws, actor, invoice.id);
  if (!sentInvoice.ok) throw new Error(sentInvoice.error);
  const deposit = sentInvoice.value.schedule[0]!;
  // The deposit, recorded the way a Stripe webhook would record it. The ids
  // say "demo" so nobody mistakes them for a real Stripe payment.
  const paid = await applyBillingEvent(db, ws, {
    kind: "checkout_completed",
    paymentStatus: "paid",
    eventId: "evt_demo_deposit",
    sessionId: "cs_demo_deposit",
    amountTotal: deposit.amount,
    currency: "gbp",
    paymentIntentId: "pi_demo_deposit",
    method: "card",
    metadata: {
      clientoro_workspace_id: ws,
      clientoro_invoice_id: invoice.id,
      clientoro_schedule_item_id: deposit.id,
    },
  });
  if (paid.result !== "payment") throw new Error("Couldn't record the demo deposit.");

  const questionnaire = await createForm(db, ws, "questionnaire");
  const asked = await sendQuestionnaire(db, ws, actor, hartwell.id, questionnaire.id);
  if (!asked.ok) throw new Error(asked.error);
  await createForm(db, ws, "lead");
  await createBookingLink(db, ws);

  // Ashdown: a proposal sent and waiting for an answer.
  const pending = await createProposal(db, ws, ashdown.id);
  if (pending) {
    await addPackageLine(db, ws, pending.id, fullDay!.id);
    await sendProposal(db, ws, actor, pending.id);
  }

  // The invoice started the "remind about unpaid invoices" workflow. Take its
  // first step now, so the reminder waits in the queue for three days.
  const clock = new Date();
  await startRuns(db, clock);
  const runs = await db
    .select({ id: workflowRuns.id })
    .from(workflowRuns)
    .where(eq(workflowRuns.workspaceId, ws));
  const deps = { mailer: refusingMailer, url: options.url ?? ((p: string) => p) };
  for (const run of runs) await processRun(db, deps, run.id, clock);

  return { status: "created", workspaceId: ws, userId: actor };
}
