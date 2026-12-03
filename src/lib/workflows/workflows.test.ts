import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  activityEvents,
  contracts,
  formRequests,
  invoices,
  projects,
  proposals,
  workflowRuns,
  workflows,
  workspaces,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { addInvoiceLine, createInvoice, sendInvoice } from "@/lib/billing/invoices";
import { runInvoiceReminders } from "@/lib/billing/reminders";
import { createPackage } from "@/lib/docs/packages";
import {
  addPackageLine,
  createProposal,
  respondToProposal,
  sendProposal,
} from "@/lib/docs/proposals";
import { memoryMailer, type Mailer } from "@/lib/email";
import { createForm, getForm, submitLeadForm } from "@/lib/forms/forms";
import { createTestDb } from "@/test/db";
import { createClientRow, createProjectRow, createWorkspace } from "@/test/factories";
import { processRun, startRuns, tick } from "./engine";
import { fillMergeFields } from "./steps";
import {
  addStep,
  createWorkflow,
  ensureDefaultsEverywhere,
  ensureDefaultWorkflows,
  getWorkflow,
  listWorkflows,
  moveStep,
  removeStep,
  replaceStep,
  setWorkflowEnabled,
  updateWorkflowDetails,
} from "./workflows";

let db: AnyDb;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

const DAY = 86_400_000;
const url = (path: string) => `https://studio.example${path}`;
const earlier = () => new Date(Date.now() - 1000);
let ipSeq = 0;

async function runsFor(workflowId: string) {
  return db.select().from(workflowRuns).where(eq(workflowRuns.workflowId, workflowId));
}

/** A studio with the default "inquiry → proposal" workflow turned on, and a lead form. */
async function studioWithInquiryWorkflow() {
  const { workspace, user } = await createWorkspace(db);
  await ensureDefaultWorkflows(db, workspace.id);
  const pkg = await createPackage(db, workspace.id, {
    name: "Elopement",
    description: null,
    priceAmount: 150000,
  });
  const wf = (await listWorkflows(db, workspace.id)).find(
    (w) => w.templateKey === "inquiry-proposal",
  )!;
  expect(wf.enabled).toBe(false);
  expect(
    (await replaceStep(db, workspace.id, wf.id, 0, { type: "send_proposal", packageId: pkg.id }))
      .ok,
  ).toBe(true);
  expect((await setWorkflowEnabled(db, workspace.id, wf.id, true, earlier())).ok).toBe(true);
  const form = await createForm(db, workspace.id, "lead");
  return { workspace, user, wf, form, pkg };
}

async function submitInquiry(
  form: { id: string; token: string },
  workspaceId: string,
  email: string,
) {
  const fields = (await getForm(db, workspaceId, form.id))!.fields;
  const result = await submitLeadForm(
    db,
    form.token,
    {
      [fields.find((f) => f.mapTo === "name")!.id]: "Ada Quill",
      [fields.find((f) => f.mapTo === "email")!.id]: email,
    },
    { ip: `198.51.100.${++ipSeq}` },
  );
  if (!result.ok) throw new Error(result.reason);
  return result;
}

describe("workflows", () => {
  it("a lead form with the default workflow sends a proposal once, even when retried", async () => {
    const { workspace, wf, form } = await studioWithInquiryWorkflow();
    const inquiry = await submitInquiry(form, workspace.id, "ada@example.com");
    const mailer = memoryMailer();

    const first = await tick(db, { mailer, url });
    expect(first.started).toBeGreaterThanOrEqual(1);
    const [proposal] = await db
      .select()
      .from(proposals)
      .where(eq(proposals.projectId, inquiry.projectId));
    expect(proposal!.status).toBe("sent");
    const proposalEmails = mailer.sent.filter((m) => m.subject.includes("sent you a proposal"));
    expect(proposalEmails).toHaveLength(1);
    expect(proposalEmails[0]!.to).toBe("ada@example.com");

    // Retries: the tick again, and the job for the same run again.
    await tick(db, { mailer, url });
    const runs = await runsFor(wf.id);
    expect(runs).toHaveLength(1);
    expect(await processRun(db, { mailer, url }, runs[0]!.id)).toBe(0);
    expect(mailer.sent.filter((m) => m.subject.includes("sent you a proposal"))).toHaveLength(1);
    expect(runs[0]!.status).toBe("done");
    expect(runs[0]!.log.map((e) => e.outcome)).toEqual(["done", "email_sent"]);
    const all = await db.select().from(proposals).where(eq(proposals.projectId, inquiry.projectId));
    expect(all).toHaveLength(1);
  });

  it("two workers processing the same run at once take the step once", async () => {
    const { workspace, wf, form } = await studioWithInquiryWorkflow();
    const inquiry = await submitInquiry(form, workspace.id, "bo@example.com");
    await startRuns(db);
    const [run] = await runsFor(wf.id);
    const mailer = memoryMailer();
    await Promise.all([
      processRun(db, { mailer, url }, run!.id),
      processRun(db, { mailer, url }, run!.id),
    ]);
    const all = await db.select().from(proposals).where(eq(proposals.projectId, inquiry.projectId));
    expect(all).toHaveLength(1);
    expect(mailer.sent).toHaveLength(1);
  });

  it("never replays events from before it was turned on", async () => {
    const { workspace, user } = await createWorkspace(db);
    const form = await createForm(db, workspace.id, "lead");
    await submitInquiry(form, workspace.id, "old@example.com");
    const wf = await createWorkflow(db, workspace.id);
    await addStep(db, workspace.id, wf.id, { type: "send_email", subject: "Hi", body: "Hello" });
    await setWorkflowEnabled(db, workspace.id, wf.id, true);
    await startRuns(db);
    expect(await runsFor(wf.id)).toHaveLength(0);
    // Changing the trigger starts from now too.
    await updateWorkflowDetails(db, workspace.id, wf.id, {
      name: "x",
      trigger: "proposal_accepted",
    });
    await startRuns(db);
    expect(await runsFor(wf.id)).toHaveLength(0);
    void user;
  });

  it("waits, fills merge fields, and stops when the workflow is turned off", async () => {
    const { workspace } = await createWorkspace(db, { name: "Northlight" });
    const form = await createForm(db, workspace.id, "lead");
    const wf = await createWorkflow(db, workspace.id);
    await addStep(db, workspace.id, wf.id, { type: "wait", days: 2 });
    await addStep(db, workspace.id, wf.id, {
      type: "send_email",
      subject: "Hello {{first_name}}",
      body: "Thanks for writing to {{studio_name}} about {{project_title}}.",
    });
    await setWorkflowEnabled(db, workspace.id, wf.id, true, earlier());
    await submitInquiry(form, workspace.id, "cy@example.com");
    const mailer = memoryMailer();
    const now = Date.now();
    await tick(db, { mailer, url }, new Date(now));
    await tick(db, { mailer, url }, new Date(now + DAY));
    expect(mailer.sent).toHaveLength(0);
    await tick(db, { mailer, url }, new Date(now + 2 * DAY + 1000));
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]!.subject).toBe("Hello Ada");
    expect(mailer.sent[0]!.text).toContain(
      "Thanks for writing to Northlight about Inquiry from Ada Quill.",
    );

    // A second inquiry, then the studio turns the workflow off while it waits.
    await submitInquiry(form, workspace.id, "dee@example.com");
    await tick(db, { mailer, url }, new Date(now + 2 * DAY + 2000));
    await setWorkflowEnabled(db, workspace.id, wf.id, false);
    await tick(db, { mailer, url }, new Date(now + 5 * DAY));
    expect(mailer.sent).toHaveLength(1);
    const runs = await runsFor(wf.id);
    expect(runs.map((r) => r.status).sort()).toEqual(["cancelled", "done"]);
  });

  it("pauses for a read-only studio and sends no backlog when it resumes", async () => {
    const { workspace } = await createWorkspace(db, { plan: "cloud_solo" });
    const form = await createForm(db, workspace.id, "lead");
    const wf = await createWorkflow(db, workspace.id);
    await addStep(db, workspace.id, wf.id, { type: "wait", days: 2 });
    await addStep(db, workspace.id, wf.id, { type: "send_email", subject: "Hi", body: "Hello" });
    await setWorkflowEnabled(db, workspace.id, wf.id, true, earlier());
    await submitInquiry(form, workspace.id, "early@example.com");
    const mailer = memoryMailer();
    const now = Date.now();
    await tick(db, { mailer, url }, new Date(now));
    expect(await runsFor(wf.id)).toHaveLength(1);

    // Read-only: a client's inquiry arrives, the waiting step falls due, nothing happens.
    await submitInquiry(form, workspace.id, "during@example.com");
    const paused = new Set([workspace.id]);
    const during = await tick(db, { mailer, url }, new Date(now + 2 * DAY + 1000), paused);
    expect(during).toEqual({ started: 0, steps: 0 });
    expect(mailer.sent).toHaveLength(0);

    // The studio subscribes: the backlog is skipped, not sent late.
    await db
      .update(workspaces)
      .set({ automationsResumeAt: new Date(now + 3 * DAY) })
      .where(eq(workspaces.id, workspace.id));
    await tick(db, { mailer, url }, new Date(now + 3 * DAY + 1000));
    expect(mailer.sent).toHaveLength(0);
    const runs = await runsFor(wf.id);
    expect(runs).toHaveLength(1);
    expect(runs[0]!.status).toBe("cancelled");
    expect(runs[0]!.log.at(-1)?.detail ?? JSON.stringify(runs[0]!.log)).toContain("read-only");
  });

  it("checks package ids against the workspace when saving and when running", async () => {
    const { workspace } = await createWorkspace(db);
    const foreign = await createWorkspace(db);
    const foreignPkg = await createPackage(db, foreign.workspace.id, {
      name: "Not yours",
      description: null,
      priceAmount: 100,
    });
    const wf = await createWorkflow(db, workspace.id);
    expect(
      await addStep(db, workspace.id, wf.id, { type: "send_proposal", packageId: foreignPkg.id }),
    ).toEqual({
      ok: false,
      error: "That package no longer exists.",
    });
    // Smuggled into the JSON directly: the run fails instead of using it.
    await db
      .update(workflows)
      .set({
        steps: [{ type: "send_proposal", packageId: foreignPkg.id }],
        enabled: true,
        enabledAt: earlier(),
      })
      .where(eq(workflows.id, wf.id));
    const form = await createForm(db, workspace.id, "lead");
    const inquiry = await submitInquiry(form, workspace.id, "eve@example.com");
    await tick(db, { mailer: memoryMailer(), url });
    const [run] = await runsFor(wf.id);
    expect(run!.status).toBe("failed");
    expect(run!.log.at(-1)!.detail).toContain("That package no longer exists.");
    expect(
      await db.select().from(proposals).where(eq(proposals.projectId, inquiry.projectId)),
    ).toEqual([]);
  });

  it("logs an email that couldn't be sent, without undoing the step", async () => {
    const { workspace, wf, form } = await studioWithInquiryWorkflow();
    const inquiry = await submitInquiry(form, workspace.id, "fay@example.com");
    const broken: Mailer = {
      async send() {
        throw new Error("SMTP down");
      },
    };
    await tick(db, { mailer: broken, url });
    const [run] = await runsFor(wf.id);
    expect(run!.status).toBe("done");
    expect(run!.log.at(-1)).toMatchObject({ outcome: "email_failed" });
    const [proposal] = await db
      .select()
      .from(proposals)
      .where(eq(proposals.projectId, inquiry.projectId));
    expect(proposal!.status).toBe("sent");
  });

  it("stops runs for archived projects", async () => {
    const { workspace } = await createWorkspace(db);
    const form = await createForm(db, workspace.id, "lead");
    const wf = await createWorkflow(db, workspace.id);
    await addStep(db, workspace.id, wf.id, { type: "wait", days: 1 });
    await addStep(db, workspace.id, wf.id, { type: "send_email", subject: "Hi", body: "Hello" });
    await setWorkflowEnabled(db, workspace.id, wf.id, true, earlier());
    const inquiry = await submitInquiry(form, workspace.id, "gus@example.com");
    const mailer = memoryMailer();
    await tick(db, { mailer, url });
    await db.update(projects).set({ stage: "archived" }).where(eq(projects.id, inquiry.projectId));
    await tick(db, { mailer, url }, new Date(Date.now() + 2 * DAY));
    expect(mailer.sent).toHaveLength(0);
    expect((await runsFor(wf.id))[0]!.status).toBe("cancelled");
  });

  it("gives every studio its defaults from the worker, with the reminder on", async () => {
    const { workspace } = await createWorkspace(db);
    await ensureDefaultsEverywhere(db);
    const list = await listWorkflows(db, workspace.id);
    expect(list.map((w) => [w.templateKey, w.enabled]).sort()).toEqual([
      ["inquiry-proposal", false],
      ["invoice-reminder", true],
      ["payment-questionnaire", false],
    ]);
    await ensureDefaultsEverywhere(db);
    expect(await listWorkflows(db, workspace.id)).toHaveLength(3);
  });

  it("the reminder step and the hourly job together send one reminder", async () => {
    const { workspace, user } = await createWorkspace(db);
    await ensureDefaultWorkflows(db, workspace.id, earlier());
    const client = await createClientRow(db, workspace.id);
    const project = await createProjectRow(db, workspace.id, client.id);
    const invoice = (await createInvoice(db, workspace.id, project.id))!;
    await addInvoiceLine(db, workspace.id, invoice.id, {
      description: "Coverage",
      details: null,
      quantity: 1,
      unitAmount: 100000,
    });
    const sent = await sendInvoice(db, workspace.id, user.id, invoice.id);
    expect(sent.ok).toBe(true);
    const mailer = memoryMailer();
    const now = Date.now();
    await tick(db, { mailer, url }, new Date(now + 60_000));
    const later = new Date(now + 3 * DAY + 3_600_000);
    await Promise.all([
      tick(db, { mailer, url }, later),
      runInvoiceReminders(db, mailer, later, (t) => url(`/p/invoice/${t}`)),
    ]);
    const reminders = mailer.sent.filter((m) => /^(Reminder|Overdue):/.test(m.subject));
    expect(reminders).toHaveLength(1);
    const wf = (await listWorkflows(db, workspace.id)).find(
      (w) => w.templateKey === "invoice-reminder",
    )!;
    const [run] = await db
      .select()
      .from(workflowRuns)
      .where(and(eq(workflowRuns.workflowId, wf.id), eq(workflowRuns.subjectId, invoice.id)));
    expect(run!.status).toBe("done");
  });

  it("an accepted proposal sends a contract and an invoice, once each", async () => {
    const { workspace, user } = await createWorkspace(db);
    const client = await createClientRow(db, workspace.id);
    const project = await createProjectRow(db, workspace.id, client.id);
    const pkg = await createPackage(db, workspace.id, {
      name: "Day",
      description: null,
      priceAmount: 200000,
    });
    const wf = await createWorkflow(db, workspace.id);
    await updateWorkflowDetails(db, workspace.id, wf.id, {
      name: "Booked",
      trigger: "proposal_accepted",
    });
    await addStep(db, workspace.id, wf.id, { type: "send_contract" });
    await addStep(db, workspace.id, wf.id, { type: "send_invoice" });
    await setWorkflowEnabled(db, workspace.id, wf.id, true, earlier());
    const proposal = (await createProposal(db, workspace.id, project.id))!;
    expect((await addPackageLine(db, workspace.id, proposal.id, pkg.id)).ok).toBe(true);
    expect((await sendProposal(db, workspace.id, user.id, proposal.id)).ok).toBe(true);
    expect((await respondToProposal(db, proposal.token, "accepted")).ok).toBe(true);
    const mailer = memoryMailer();
    await tick(db, { mailer, url });
    await tick(db, { mailer, url });
    const [run] = await runsFor(wf.id);
    expect(run!.status).toBe("done");
    expect(run!.log.filter((e) => e.outcome === "failed")).toEqual([]);
    expect(
      await db.select().from(contracts).where(eq(contracts.projectId, project.id)),
    ).toHaveLength(1);
    const inv = await db.select().from(invoices).where(eq(invoices.projectId, project.id));
    expect(inv).toHaveLength(1);
    expect(inv[0]!.status).not.toBe("draft");
  });

  it("refuses forged step positions and on/off values", async () => {
    const { workspace } = await createWorkspace(db);
    const wf = await createWorkflow(db, workspace.id);
    await addStep(db, workspace.id, wf.id, { type: "wait", days: 1 });
    await addStep(db, workspace.id, wf.id, { type: "send_reminder" });
    const before = (await getWorkflow(db, workspace.id, wf.id))!.steps;
    const email = { type: "send_email", subject: "Hi", body: "Hello" } as const;
    for (const index of [-1, 2, 0.5, "__proto__", "0", NaN] as unknown as number[]) {
      expect((await replaceStep(db, workspace.id, wf.id, index, email)).ok).toBe(false);
      await removeStep(db, workspace.id, wf.id, index);
      await moveStep(db, workspace.id, wf.id, index, 1);
    }
    await moveStep(db, workspace.id, wf.id, 0, 2 as unknown as 1);
    await moveStep(db, workspace.id, wf.id, 0, "1" as unknown as 1);
    expect((await getWorkflow(db, workspace.id, wf.id))!.steps).toEqual(before);
    expect(
      (await setWorkflowEnabled(db, workspace.id, wf.id, "yes" as unknown as boolean)).ok,
    ).toBe(false);
    expect((await getWorkflow(db, workspace.id, wf.id))!.enabled).toBe(false);
  });

  it("retries a step that throws, then stops after three tries", async () => {
    const { workspace } = await createWorkspace(db);
    const form = await createForm(db, workspace.id, "lead");
    const wf = await createWorkflow(db, workspace.id);
    await addStep(db, workspace.id, wf.id, { type: "send_email", subject: "Hi", body: "Hello" });
    await setWorkflowEnabled(db, workspace.id, wf.id, true, earlier());
    await submitInquiry(form, workspace.id, "hal@example.com");
    const now = Date.now();
    await startRuns(db, new Date(now));
    const [started] = await runsFor(wf.id);
    // A broken step written straight into the run: filling its merge fields throws.
    await db
      .update(workflowRuns)
      .set({ steps: [{ type: "send_email", subject: null, body: null } as never] })
      .where(eq(workflowRuns.id, started!.id));
    const mailer = memoryMailer();
    const deps = { mailer, url };
    await processRun(db, deps, started!.id, new Date(now));
    let [run] = await runsFor(wf.id);
    expect(run!.status).toBe("running");
    expect(run!.attempts).toBe(1);
    expect(run!.currentStep).toBe(0);
    expect(run!.nextRunAt.getTime()).toBe(now + 5 * 60_000);
    // Not due yet: nothing happens.
    await processRun(db, deps, started!.id, new Date(now + 60_000));
    expect((await runsFor(wf.id))[0]!.attempts).toBe(1);
    await processRun(db, deps, started!.id, new Date(now + 5 * 60_000));
    await processRun(db, deps, started!.id, new Date(now + 10 * 60_000));
    [run] = await runsFor(wf.id);
    expect(run!.attempts).toBe(3);
    expect(run!.status).toBe("failed");
    expect(run!.log.at(-1)!.detail).toMatch(/^Stopped after 3 tries/);
    expect(mailer.sent).toHaveLength(0);
  });

  it("sends the questionnaire once when the deposit and the balance are both paid", async () => {
    const { workspace } = await createWorkspace(db);
    const client = await createClientRow(db, workspace.id);
    const project = await createProjectRow(db, workspace.id, client.id);
    const questionnaire = await createForm(db, workspace.id, "questionnaire");
    await ensureDefaultWorkflows(db, workspace.id);
    const wf = (await listWorkflows(db, workspace.id)).find(
      (w) => w.templateKey === "payment-questionnaire",
    )!;
    expect(
      (
        await replaceStep(db, workspace.id, wf.id, 0, {
          type: "send_questionnaire",
          formId: questionnaire.id,
        })
      ).ok,
    ).toBe(true);
    await setWorkflowEnabled(db, workspace.id, wf.id, true, earlier());
    for (let i = 0; i < 2; i++) {
      await db.insert(activityEvents).values({
        workspaceId: workspace.id,
        clientId: client.id,
        projectId: project.id,
        kind: "payment_received",
        data: {},
      });
    }
    const mailer = memoryMailer();
    await tick(db, { mailer, url });
    const runs = await runsFor(wf.id);
    expect(runs).toHaveLength(2);
    expect(runs.flatMap((r) => r.log.map((e) => e.outcome)).sort()).toEqual([
      "done",
      "email_sent",
      "skipped",
    ]);
    expect(
      await db.select().from(formRequests).where(eq(formRequests.projectId, project.id)),
    ).toHaveLength(1);
    expect(mailer.sent).toHaveLength(1);
  });

  it("fills merge fields and leaves unknown ones alone", () => {
    expect(
      fillMergeFields("Hi {{ first_name }}, {{unknown}}", {
        clientName: "Ada Quill",
        projectTitle: "",
        studioName: "",
        eventDate: "",
      }),
    ).toBe("Hi Ada, {{unknown}}");
  });
});
