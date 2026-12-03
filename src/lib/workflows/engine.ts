import { and, asc, desc, eq, gt, inArray, isNull, lte, ne, notInArray, sql } from "drizzle-orm";
import {
  activityEvents,
  clients,
  contracts,
  formRequests,
  invoices,
  projects,
  proposals,
  workflowRuns,
  workflows,
  workspaces,
  type WorkflowLogEntry,
  type WorkflowRun,
  type WorkflowStep,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { contractSentEmail, proposalSentEmail } from "@/emails/documents";
import { questionnaireRequestEmail } from "@/emails/inquiries";
import { documentReminderEmail, workflowEmail } from "@/emails/workflows";
import { createInvoice, deleteDraftInvoice, getInvoice, sendInvoice } from "@/lib/billing/invoices";
import { emailInvoice } from "@/lib/billing/notify";
import { remindInvoice } from "@/lib/billing/reminders";
import { isUuid } from "@/lib/crm/validation";
import { createContract, deleteDraftContract, sendContract } from "@/lib/docs/contracts";
import {
  addPackageLine,
  createProposal,
  deleteDraftProposal,
  sendProposal,
} from "@/lib/docs/proposals";
import type { Mailer } from "@/lib/email";
import { formatEventDate, todayIn } from "@/lib/format";
import { sendQuestionnaire } from "@/lib/forms/questionnaires";
import { formatMoney } from "@/lib/money";
import { checkStepRefs, ensureDefaultsEverywhere } from "./workflows";
import { describeStep, fillMergeFields, parseSteps, TRIGGER_EVENTS } from "./steps";

/** What the engine needs from outside: a mailer and absolute links (APP_URL). */
export type EngineDeps = { mailer: Mailer; url: (path: string) => string };

/** Events older than this never start runs (a worker that was down for a week doesn't flood clients). */
export const EVENT_WINDOW_DAYS = 7;
/** A step that throws is retried this many times, 5 minutes apart, then the run fails. */
export const MAX_ATTEMPTS = 3;
const DAY = 86_400_000;

type Tx = AnyDb;
/** Work to do after the step's transaction commits: emails. Each reports what happened for the log. */
type After = () => Promise<Omit<WorkflowLogEntry, "step" | "at">>;
type StepResult =
  | { outcome: "done" | "skipped"; detail: string; after?: After[]; waitUntil?: Date }
  | { outcome: "failed"; detail: string };

const entry = (
  step: number,
  at: Date,
  e: Omit<WorkflowLogEntry, "step" | "at">,
): WorkflowLogEntry => ({
  step,
  at: at.toISOString(),
  ...e,
});

const appendLog = (entries: WorkflowLogEntry[]) =>
  sql`${workflowRuns.log} || ${JSON.stringify(entries)}::jsonb`;

// --- Starting runs ----------------------------------------------------------

/**
 * Starts a run for every enabled workflow and every matching event recorded
 * after the workflow was turned on. The unique (workflow, event) key makes
 * this safe to repeat: a retry or a second worker starts nothing new.
 */
/**
 * `paused`: workspaces that are read-only now (cloud trial over, no subscription).
 * They start no runs and take no steps. Events from before a studio's
 * automations_resume_at never start runs, and steps that fell due before it are
 * stopped, so a studio that subscribes again sends its clients no backlog.
 */
export async function startRuns(
  db: AnyDb,
  now = new Date(),
  paused: ReadonlySet<string> = new Set(),
): Promise<number> {
  await ensureDefaultsEverywhere(db, now);
  const since = new Date(now.getTime() - EVENT_WINDOW_DAYS * DAY);
  let started = 0;
  for (const [trigger, kind] of Object.entries(TRIGGER_EVENTS) as [
    keyof typeof TRIGGER_EVENTS,
    (typeof TRIGGER_EVENTS)[keyof typeof TRIGGER_EVENTS],
  ][]) {
    const rows = await db
      .select({ workflow: workflows, event: activityEvents })
      .from(workflows)
      .innerJoin(
        activityEvents,
        and(
          eq(activityEvents.workspaceId, workflows.workspaceId),
          eq(activityEvents.kind, kind),
          gt(activityEvents.createdAt, workflows.enabledAt),
          gt(activityEvents.createdAt, since),
          lte(activityEvents.createdAt, now),
        ),
      )
      .innerJoin(workspaces, eq(workspaces.id, workflows.workspaceId))
      .leftJoin(
        workflowRuns,
        and(eq(workflowRuns.workflowId, workflows.id), eq(workflowRuns.eventId, activityEvents.id)),
      )
      .where(
        and(
          eq(workflows.trigger, trigger),
          eq(workflows.enabled, true),
          isNull(workflowRuns.id),
          sql`${activityEvents.createdAt} > coalesce(${workspaces.automationsResumeAt}, '-infinity'::timestamptz)`,
          paused.size ? notInArray(workflows.workspaceId, [...paused]) : undefined,
        ),
      )
      .orderBy(asc(activityEvents.createdAt))
      .limit(500);
    for (const { workflow, event } of rows) {
      const steps = parseSteps(workflow.steps);
      if (steps.length === 0) continue;
      const data = (event.data ?? {}) as Record<string, unknown>;
      const subject = [data.invoiceId, data.proposalId, data.contractId, data.bookingId].find(
        (v): v is string => typeof v === "string" && isUuid(v),
      );
      const inserted = await db
        .insert(workflowRuns)
        .values({
          workspaceId: workflow.workspaceId,
          workflowId: workflow.id,
          eventId: event.id,
          trigger,
          clientId: event.clientId,
          projectId: event.projectId,
          subjectId: subject ?? null,
          steps,
          nextRunAt: now,
          createdAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: workflowRuns.id });
      started += inserted.length;
    }
  }
  return started;
}

export async function dueRunIds(
  db: AnyDb,
  now = new Date(),
  limit = 200,
  paused: ReadonlySet<string> = new Set(),
) {
  const rows = await db
    .select({ id: workflowRuns.id })
    .from(workflowRuns)
    .where(
      and(
        eq(workflowRuns.status, "running"),
        lte(workflowRuns.nextRunAt, now),
        paused.size ? notInArray(workflowRuns.workspaceId, [...paused]) : undefined,
      ),
    )
    .orderBy(asc(workflowRuns.nextRunAt))
    .limit(limit);
  return rows.map((r) => r.id);
}

/** The worker's job: start runs for new events, then advance every run that is due. */
export async function tick(
  db: AnyDb,
  deps: EngineDeps,
  now = new Date(),
  paused: ReadonlySet<string> = new Set(),
) {
  const started = await startRuns(db, now, paused);
  let steps = 0;
  for (const id of await dueRunIds(db, now, 200, paused)) {
    steps += await processRun(db, deps, id, now);
  }
  return { started, steps };
}

// --- Running steps ----------------------------------------------------------

/**
 * Advances one run as far as it can go now. Each step runs in a transaction
 * that holds the run's row lock and checks current_step, so a retried job or
 * a second worker never repeats a step. Emails go after the commit, at most
 * once, and their outcome is written to the log. Returns the steps taken.
 */
export async function processRun(
  db: AnyDb,
  deps: EngineDeps,
  runId: string,
  now = new Date(),
): Promise<number> {
  let taken = 0;
  for (let guard = 0; guard < 20; guard++) {
    let after: After[] = [];
    let stepIndex = -1;
    try {
      const advanced = await db.transaction(async (tx) => {
        const [run] = await tx
          .select()
          .from(workflowRuns)
          .where(
            and(
              eq(workflowRuns.id, runId),
              eq(workflowRuns.status, "running"),
              lte(workflowRuns.nextRunAt, now),
            ),
          )
          .for("update");
        if (!run) return false;
        stepIndex = run.currentStep;
        const stop = await shouldStop(tx as unknown as AnyDb, run);
        if (stop) {
          await tx
            .update(workflowRuns)
            .set({
              status: "cancelled",
              finishedAt: now,
              log: appendLog([entry(run.currentStep, now, { outcome: "cancelled", detail: stop })]),
            })
            .where(eq(workflowRuns.id, run.id));
          return false;
        }
        const step = run.steps[run.currentStep];
        if (!step) {
          await tx
            .update(workflowRuns)
            .set({ status: "done", finishedAt: now })
            .where(eq(workflowRuns.id, run.id));
          return false;
        }
        const result = await runStep(tx as unknown as AnyDb, db, deps, run, step, now);
        const isLast = run.currentStep + 1 >= run.steps.length;
        const failed = result.outcome === "failed";
        await tx
          .update(workflowRuns)
          .set({
            currentStep: failed ? run.currentStep : run.currentStep + 1,
            status: failed ? "failed" : isLast ? "done" : "running",
            finishedAt: failed || isLast ? now : null,
            nextRunAt:
              !failed && "waitUntil" in result && result.waitUntil ? result.waitUntil : now,
            attempts: 0,
            log: appendLog([
              entry(run.currentStep, now, { outcome: result.outcome, detail: result.detail }),
            ]),
          })
          .where(eq(workflowRuns.id, run.id));
        if (!failed && "after" in result && result.after) after = result.after;
        return !failed;
      });
      if (stepIndex >= 0 && (advanced || after.length > 0)) taken++;
      await runAfter(db, runId, stepIndex, after, now);
      if (!advanced) return taken;
    } catch (error) {
      // The step's transaction rolled back, so record the failure in a new one.
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[workflows] run ${runId} step ${stepIndex}:`, message);
      await recordCrash(db, runId, stepIndex, message, now);
      return taken;
    }
  }
  return taken;
}

async function runAfter(db: AnyDb, runId: string, step: number, after: After[], now: Date) {
  if (after.length === 0) return;
  const entries: WorkflowLogEntry[] = [];
  for (const job of after) {
    try {
      entries.push(entry(step, now, await job()));
    } catch (error) {
      entries.push(
        entry(step, now, {
          outcome: "email_failed",
          detail: `The email could not be sent: ${error instanceof Error ? error.message : error}`,
        }),
      );
    }
  }
  await db
    .update(workflowRuns)
    .set({ log: appendLog(entries) })
    .where(eq(workflowRuns.id, runId));
}

async function recordCrash(db: AnyDb, runId: string, step: number, message: string, now: Date) {
  const [run] = await db
    .select({ attempts: workflowRuns.attempts })
    .from(workflowRuns)
    .where(eq(workflowRuns.id, runId));
  if (!run) return;
  const attempts = run.attempts + 1;
  const giveUp = attempts >= MAX_ATTEMPTS;
  await db
    .update(workflowRuns)
    .set({
      attempts,
      ...(giveUp
        ? {
            status: "failed" as const,
            finishedAt: now,
            log: appendLog([
              entry(Math.max(step, 0), now, {
                outcome: "failed",
                detail: `Stopped after ${attempts} tries: ${message.slice(0, 300)}`,
              }),
            ]),
          }
        : { nextRunAt: new Date(now.getTime() + 5 * 60_000) }),
    })
    .where(and(eq(workflowRuns.id, runId), eq(workflowRuns.status, "running")));
}

/** A run stops when its workflow is turned off or its project is archived or cancelled. */
async function shouldStop(db: AnyDb, run: WorkflowRun): Promise<string | null> {
  const [workflow] = await db
    .select({ enabled: workflows.enabled })
    .from(workflows)
    .where(and(eq(workflows.workspaceId, run.workspaceId), eq(workflows.id, run.workflowId)));
  if (!workflow?.enabled) return "Stopped: the workflow was turned off.";
  const [workspace] = await db
    .select({ resumeAt: workspaces.automationsResumeAt })
    .from(workspaces)
    .where(eq(workspaces.id, run.workspaceId));
  if (workspace?.resumeAt && run.nextRunAt < workspace.resumeAt) {
    return "Stopped: this step fell due while the studio was read-only.";
  }
  if (run.projectId) {
    const [project] = await db
      .select({ stage: projects.stage, status: projects.status })
      .from(projects)
      .where(and(eq(projects.workspaceId, run.workspaceId), eq(projects.id, run.projectId)));
    if (!project) return "Stopped: the project was deleted.";
    if (project.stage === "archived") return "Stopped: the project was archived.";
    if (project.status === "cancelled") return "Stopped: the project was cancelled.";
  }
  return null;
}

async function context(db: AnyDb, run: WorkflowRun) {
  const [row] = await db
    .select({ client: clients, studioName: workspaces.name, timezone: workspaces.timezone })
    .from(clients)
    .innerJoin(workspaces, eq(workspaces.id, clients.workspaceId))
    .where(and(eq(clients.workspaceId, run.workspaceId), eq(clients.id, run.clientId)));
  const [project] = run.projectId
    ? await db
        .select()
        .from(projects)
        .where(and(eq(projects.workspaceId, run.workspaceId), eq(projects.id, run.projectId)))
    : [];
  return { ...row!, project: project ?? null };
}

async function runStep(
  db: Tx,
  /** The connection outside the step's transaction, for work after it commits. */
  outer: AnyDb,
  deps: EngineDeps,
  run: WorkflowRun,
  step: WorkflowStep,
  now: Date,
): Promise<StepResult> {
  const ws = run.workspaceId;
  const ctx = await context(db, run);
  const label = describeStep(step);
  const problem = await checkStepRefs(db, ws, step);
  if (problem) return { outcome: "failed", detail: `${label}: ${problem}` };
  const needsProject = step.type !== "send_email" && step.type !== "wait";
  if (needsProject && !ctx.project) {
    return { outcome: "skipped", detail: `${label}: skipped, this event has no project.` };
  }
  const projectId = ctx.project?.id ?? "";

  switch (step.type) {
    case "wait":
      return {
        outcome: "done",
        detail: label,
        waitUntil: new Date(now.getTime() + step.days * DAY),
      };

    case "send_proposal": {
      if (!step.packageId) return { outcome: "failed", detail: "Choose a package for this step." };
      const [existing] = await db
        .select({ id: proposals.id })
        .from(proposals)
        .where(
          and(
            eq(proposals.workspaceId, ws),
            eq(proposals.projectId, projectId),
            ne(proposals.status, "draft"),
          ),
        )
        .limit(1);
      if (existing) return { outcome: "skipped", detail: "Skipped: a proposal was already sent." };
      const draft = await createProposal(db, ws, projectId);
      if (!draft) return { outcome: "failed", detail: "The project no longer exists." };
      const line = await addPackageLine(db, ws, draft.id, step.packageId);
      if (!line.ok) {
        await deleteDraftProposal(db, ws, draft.id);
        return { outcome: "failed", detail: line.error };
      }
      const sent = await sendProposal(db, ws, null, draft.id);
      if (!sent.ok) {
        await deleteDraftProposal(db, ws, draft.id);
        return { outcome: "failed", detail: sent.error };
      }
      const { proposal, client, total } = sent.value;
      return {
        outcome: "done",
        detail: `Sent “${proposal.title}”.`,
        after: [
          async () => {
            const email = await proposalSentEmail({
              studioName: ctx.studioName,
              clientName: client.name,
              title: proposal.title,
              total: formatMoney(total, proposal.currency),
              url: deps.url(`/p/proposal/${proposal.token}`),
            });
            await deps.mailer.send({ to: client.email!, ...email });
            return { outcome: "email_sent", detail: `Emailed the proposal to ${client.email}.` };
          },
        ],
      };
    }

    case "send_contract": {
      const [existing] = await db
        .select({ id: contracts.id })
        .from(contracts)
        .where(
          and(
            eq(contracts.workspaceId, ws),
            eq(contracts.projectId, projectId),
            inArray(contracts.status, ["sent", "signed"]),
          ),
        )
        .limit(1);
      if (existing) return { outcome: "skipped", detail: "Skipped: a contract was already sent." };
      const draft = await createContract(db, ws, projectId);
      if (!draft) return { outcome: "failed", detail: "The project no longer exists." };
      const sent = await sendContract(db, ws, null, draft.id, todayIn(ctx.timezone, now));
      if (!sent.ok) {
        await deleteDraftContract(db, ws, draft.id);
        return { outcome: "failed", detail: sent.error };
      }
      const { contract, client } = sent.value;
      const title = contract.renderedTitle ?? contract.title;
      return {
        outcome: "done",
        detail: `Sent “${title}” for signing.`,
        after: [
          async () => {
            const email = await contractSentEmail({
              studioName: ctx.studioName,
              clientName: client.name,
              title,
              url: deps.url(`/p/contract/${contract.token}`),
            });
            await deps.mailer.send({ to: client.email!, ...email });
            return { outcome: "email_sent", detail: `Emailed the contract to ${client.email}.` };
          },
        ],
      };
    }

    case "send_invoice": {
      const [existing] = await db
        .select({ id: invoices.id })
        .from(invoices)
        .where(
          and(
            eq(invoices.workspaceId, ws),
            eq(invoices.projectId, projectId),
            notInArray(invoices.status, ["draft", "void"]),
          ),
        )
        .limit(1);
      if (existing) return { outcome: "skipped", detail: "Skipped: an invoice was already sent." };
      const draft = await createInvoice(db, ws, projectId);
      if (!draft) return { outcome: "failed", detail: "The project no longer exists." };
      const detail = await getInvoice(db, ws, draft.id);
      if (!detail || detail.lines.length === 0) {
        await deleteDraftInvoice(db, ws, draft.id);
        return {
          outcome: "failed",
          detail: "Nothing to bill: the invoice is made from an accepted proposal.",
        };
      }
      const sent = await sendInvoice(db, ws, null, draft.id);
      if (!sent.ok) {
        await deleteDraftInvoice(db, ws, draft.id);
        return { outcome: "failed", detail: sent.error };
      }
      const invoice = sent.value.invoice;
      return {
        outcome: "done",
        detail: `Sent invoice “${invoice.title}”.`,
        after: [
          async () => {
            await emailInvoice(
              outer,
              deps.mailer,
              ws,
              invoice.id,
              ctx.studioName,
              deps.url(`/p/invoice/${invoice.token}`),
            );
            return { outcome: "email_sent", detail: `Emailed the invoice to ${ctx.client.email}.` };
          },
        ],
      };
    }

    case "send_questionnaire": {
      if (!step.formId)
        return { outcome: "failed", detail: "Choose a questionnaire for this step." };
      const [existing] = await db
        .select({ id: formRequests.id })
        .from(formRequests)
        .where(
          and(
            eq(formRequests.workspaceId, ws),
            eq(formRequests.projectId, projectId),
            eq(formRequests.formId, step.formId),
          ),
        )
        .limit(1);
      if (existing) {
        return { outcome: "skipped", detail: "Skipped: this questionnaire was already sent." };
      }
      const sent = await sendQuestionnaire(db, ws, null, projectId, step.formId);
      if (!sent.ok) return { outcome: "failed", detail: sent.error };
      const { request, client } = sent;
      return {
        outcome: "done",
        detail: `Sent “${request.title}”.`,
        after: client.email
          ? [
              async () => {
                const email = await questionnaireRequestEmail({
                  studioName: ctx.studioName,
                  clientName: client.name,
                  title: request.title,
                  url: deps.url(`/p/questionnaire/${request.token}`),
                });
                await deps.mailer.send({ to: client.email!, ...email });
                return {
                  outcome: "email_sent",
                  detail: `Emailed the questionnaire to ${client.email}.`,
                };
              },
            ]
          : [async () => ({ outcome: "skipped", detail: "Not emailed: the client has no email." })],
      };
    }

    case "send_email": {
      const to = ctx.client.email;
      if (!to) return { outcome: "skipped", detail: "Skipped: the client has no email." };
      const values = {
        clientName: ctx.client.name,
        projectTitle: ctx.project?.title ?? "your project",
        studioName: ctx.studioName,
        eventDate: ctx.project?.eventDate ? formatEventDate(ctx.project.eventDate) : "your date",
      };
      const subject = fillMergeFields(step.subject, values);
      const body = fillMergeFields(step.body, values);
      return {
        outcome: "done",
        detail: `Email “${subject}”.`,
        after: [
          async () => {
            const email = await workflowEmail({ studioName: ctx.studioName, subject, body });
            await deps.mailer.send({ to, ...email });
            return { outcome: "email_sent", detail: `Emailed ${to}.` };
          },
        ],
      };
    }

    case "send_reminder":
      return reminderStep(db, outer, deps, run, ctx, projectId, now);
  }
}

/**
 * Reminds the client about what they still owe on the project, oldest
 * first: the run's own invoice, then any open invoice, an unsigned contract,
 * an unanswered proposal or questionnaire. Invoice reminders go through the
 * same guarded claim as the hourly job, after this step commits.
 */
async function reminderStep(
  db: Tx,
  outer: AnyDb,
  deps: EngineDeps,
  run: WorkflowRun,
  ctx: Awaited<ReturnType<typeof context>>,
  projectId: string,
  now: Date,
): Promise<StepResult> {
  const ws = run.workspaceId;
  const [invoice] = await db
    .select({ id: invoices.id, title: invoices.title })
    .from(invoices)
    .where(
      and(
        eq(invoices.workspaceId, ws),
        eq(invoices.projectId, projectId),
        inArray(invoices.status, ["sent", "partial", "overdue"]),
        ...(run.subjectId && run.trigger === "invoice_sent"
          ? [eq(invoices.id, run.subjectId)]
          : []),
      ),
    )
    .orderBy(asc(invoices.sentAt))
    .limit(1);
  if (invoice) {
    return {
      outcome: "done",
      detail: `Reminder about invoice “${invoice.title}”.`,
      after: [
        async () => {
          const result = await remindInvoice(outer, deps.mailer, ws, invoice.id, now, (token) =>
            deps.url(`/p/invoice/${token}`),
          );
          return result.sent
            ? { outcome: "email_sent", detail: "Emailed the payment reminder." }
            : { outcome: "skipped", detail: `No reminder sent: ${result.reason}.` };
        },
      ],
    };
  }
  if (run.trigger === "invoice_sent") {
    return { outcome: "skipped", detail: "Skipped: the invoice is paid or void." };
  }
  const to = ctx.client.email;
  if (!to) return { outcome: "skipped", detail: "Skipped: the client has no email." };

  const [contract] = await db
    .select({ title: contracts.renderedTitle, token: contracts.token })
    .from(contracts)
    .where(
      and(
        eq(contracts.workspaceId, ws),
        eq(contracts.projectId, projectId),
        eq(contracts.status, "sent"),
      ),
    )
    .orderBy(asc(contracts.sentAt))
    .limit(1);
  const [proposal] = contract
    ? []
    : await db
        .select({ title: proposals.title, token: proposals.token })
        .from(proposals)
        .where(
          and(
            eq(proposals.workspaceId, ws),
            eq(proposals.projectId, projectId),
            eq(proposals.status, "sent"),
          ),
        )
        .orderBy(asc(proposals.sentAt))
        .limit(1);
  const [request] =
    contract || proposal
      ? []
      : await db
          .select({ title: formRequests.title, token: formRequests.token })
          .from(formRequests)
          .where(
            and(
              eq(formRequests.workspaceId, ws),
              eq(formRequests.projectId, projectId),
              eq(formRequests.status, "sent"),
            ),
          )
          .orderBy(desc(formRequests.sentAt))
          .limit(1);
  const target = contract
    ? {
        kind: "contract" as const,
        title: contract.title ?? "your contract",
        path: `/p/contract/${contract.token}`,
      }
    : proposal
      ? { kind: "proposal" as const, title: proposal.title, path: `/p/proposal/${proposal.token}` }
      : request
        ? {
            kind: "questionnaire" as const,
            title: request.title,
            path: `/p/questionnaire/${request.token}`,
          }
        : null;
  if (!target) return { outcome: "skipped", detail: "Skipped: nothing is waiting on the client." };
  return {
    outcome: "done",
    detail: `Reminder about the ${target.kind} “${target.title}”.`,
    after: [
      async () => {
        const email = await documentReminderEmail({
          studioName: ctx.studioName,
          clientName: ctx.client.name,
          kind: target.kind,
          title: target.title,
          url: deps.url(target.path),
        });
        await deps.mailer.send({ to, ...email });
        return { outcome: "email_sent", detail: `Emailed the reminder to ${to}.` };
      },
    ],
  };
}

// --- Studio views -----------------------------------------------------------

export async function listRuns(
  db: AnyDb,
  workspaceId: string,
  filter: { projectId?: string; workflowId?: string; limit?: number } = {},
) {
  const conditions = [eq(workflowRuns.workspaceId, workspaceId)];
  if (filter.projectId) {
    if (!isUuid(filter.projectId)) return [];
    conditions.push(eq(workflowRuns.projectId, filter.projectId));
  }
  if (filter.workflowId) {
    if (!isUuid(filter.workflowId)) return [];
    conditions.push(eq(workflowRuns.workflowId, filter.workflowId));
  }
  return db
    .select({
      run: workflowRuns,
      workflowName: workflows.name,
      clientName: clients.name,
      projectTitle: projects.title,
    })
    .from(workflowRuns)
    .innerJoin(
      workflows,
      and(
        eq(workflows.workspaceId, workflowRuns.workspaceId),
        eq(workflows.id, workflowRuns.workflowId),
      ),
    )
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, workflowRuns.workspaceId), eq(clients.id, workflowRuns.clientId)),
    )
    .leftJoin(
      projects,
      and(
        eq(projects.workspaceId, workflowRuns.workspaceId),
        eq(projects.id, workflowRuns.projectId),
      ),
    )
    .where(and(...conditions))
    .orderBy(desc(workflowRuns.createdAt))
    .limit(filter.limit ?? 50);
}

export type RunItem = Awaited<ReturnType<typeof listRuns>>[number];

/** Stops a run that hasn't finished. Steps already taken stay done. */
export async function cancelRun(db: AnyDb, workspaceId: string, runId: string, now = new Date()) {
  if (!isUuid(runId)) return false;
  return db.transaction(async (tx) => {
    const [run] = await tx
      .select()
      .from(workflowRuns)
      .where(
        and(
          eq(workflowRuns.workspaceId, workspaceId),
          eq(workflowRuns.id, runId),
          eq(workflowRuns.status, "running"),
        ),
      )
      .for("update");
    if (!run) return false;
    await tx
      .update(workflowRuns)
      .set({
        status: "cancelled",
        finishedAt: now,
        log: appendLog([
          entry(run.currentStep, now, { outcome: "cancelled", detail: "Stopped by the studio." }),
        ]),
      })
      .where(eq(workflowRuns.id, run.id));
    return true;
  });
}
