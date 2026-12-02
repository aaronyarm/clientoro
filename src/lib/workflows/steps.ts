import { z } from "zod";
import type { ActivityKind, WorkflowStep, WorkflowTrigger } from "@/db/schema";

export const TRIGGER_LABELS: Record<WorkflowTrigger, string> = {
  inquiry_received: "An inquiry form is sent",
  proposal_accepted: "A proposal is accepted",
  contract_signed: "A contract is signed",
  invoice_sent: "An invoice is sent",
  payment_received: "A payment is received",
  booking_created: "Someone books a time",
};

/** Each trigger is an activity event the app already records in the same transaction as the change. */
export const TRIGGER_EVENTS: Record<WorkflowTrigger, ActivityKind> = {
  inquiry_received: "form_submitted",
  proposal_accepted: "proposal_accepted",
  contract_signed: "contract_signed",
  invoice_sent: "invoice_sent",
  payment_received: "payment_received",
  booking_created: "booking_created",
};

export const STEP_TYPES = [
  "send_proposal",
  "send_contract",
  "send_invoice",
  "send_questionnaire",
  "send_email",
  "wait",
  "send_reminder",
] as const;
export type StepType = (typeof STEP_TYPES)[number];

export const STEP_LABELS: Record<StepType, string> = {
  send_proposal: "Send a proposal",
  send_contract: "Send the contract",
  send_invoice: "Send an invoice",
  send_questionnaire: "Send a questionnaire",
  send_email: "Send an email",
  wait: "Wait",
  send_reminder: "Send a reminder",
};

export const MAX_STEPS = 12;
export const MAX_WAIT_DAYS = 90;

export const stepSchema: z.ZodType<WorkflowStep> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("send_proposal"), packageId: z.uuid().nullable() }),
  z.object({ type: z.literal("send_contract") }),
  z.object({ type: z.literal("send_invoice") }),
  z.object({ type: z.literal("send_questionnaire"), formId: z.uuid().nullable() }),
  z.object({
    type: z.literal("send_email"),
    subject: z.string().trim().min(1, "Write a subject.").max(200),
    body: z.string().trim().min(1, "Write the message.").max(5000),
  }),
  z.object({
    type: z.literal("wait"),
    days: z.coerce
      .number()
      .int("Whole days only.")
      .min(1, "At least one day.")
      .max(MAX_WAIT_DAYS, `At most ${MAX_WAIT_DAYS} days.`),
  }),
  z.object({ type: z.literal("send_reminder") }),
]);

/** Keeps only steps that still parse; a bad stored step is dropped rather than run. */
export function parseSteps(raw: unknown): WorkflowStep[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((s) => {
    const parsed = stepSchema.safeParse(s);
    return parsed.success ? [parsed.data] : [];
  });
}

/** One line per step, for lists and the run log. */
export function describeStep(
  step: WorkflowStep,
  names: { packages?: Map<string, string>; forms?: Map<string, string> } = {},
): string {
  switch (step.type) {
    case "send_proposal":
      return step.packageId
        ? `Send a proposal with ${names.packages?.get(step.packageId) ?? "a removed package"}`
        : "Send a proposal (choose a package)";
    case "send_questionnaire":
      return step.formId
        ? `Send ${names.forms?.get(step.formId) ?? "a removed questionnaire"}`
        : "Send a questionnaire (choose one)";
    case "send_email":
      return `Email “${step.subject}”`;
    case "wait":
      return step.days === 1 ? "Wait 1 day" : `Wait ${step.days} days`;
    default:
      return STEP_LABELS[step.type];
  }
}

/** Merge fields for the "send an email" step. Values are plain text; the email escapes them. */
export function fillMergeFields(
  text: string,
  values: { clientName: string; projectTitle: string; studioName: string; eventDate: string },
): string {
  const first = values.clientName.trim().split(/\s+/)[0] ?? values.clientName;
  const map: Record<string, string> = {
    client_name: values.clientName,
    first_name: first,
    project_title: values.projectTitle,
    studio_name: values.studioName,
    event_date: values.eventDate,
  };
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (match, key: string) => map[key] ?? match);
}

export const MERGE_FIELD_HELP =
  "{{first_name}}, {{client_name}}, {{project_title}}, {{event_date}}, {{studio_name}}";

/** The built-in workflows each studio starts with. Ones that send documents start off. */
export const DEFAULT_WORKFLOWS: {
  templateKey: string;
  name: string;
  trigger: WorkflowTrigger;
  steps: WorkflowStep[];
  enabled: boolean;
}[] = [
  {
    templateKey: "inquiry-proposal",
    name: "Reply to new inquiries with a proposal",
    trigger: "inquiry_received",
    steps: [{ type: "send_proposal", packageId: null }],
    enabled: false,
  },
  {
    templateKey: "payment-questionnaire",
    name: "Send the questionnaire after the first payment",
    trigger: "payment_received",
    steps: [{ type: "send_questionnaire", formId: null }],
    enabled: false,
  },
  {
    templateKey: "invoice-reminder",
    name: "Remind about unpaid invoices",
    trigger: "invoice_sent",
    steps: [{ type: "wait", days: 3 }, { type: "send_reminder" }],
    enabled: true,
  },
];
