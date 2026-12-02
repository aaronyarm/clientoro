import { and, count, desc, eq, gte, isNull, sql } from "drizzle-orm";
import {
  clients,
  formRequests,
  forms,
  formSubmissions,
  notes,
  projects,
  workspaces,
  type Form,
  type FormAnswers,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "@/lib/crm/activity";
import { excerpt } from "@/lib/crm/projects";
import { isUuid } from "@/lib/crm/validation";
import { isPublicToken, newPublicToken, sha256Hex } from "@/lib/esign/hash";
import {
  answerText,
  conditionSources,
  hasOptions,
  LOCKED_TARGETS,
  MAP_TYPES,
  MAX_FIELDS,
  newFieldId,
  parseFields,
  starterFields,
  validateAnswers,
  type FieldType,
  type FormField,
  type MapTarget,
} from "./fields";

export type FormKind = Form["kind"];
type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

/** At most this many submissions per sender and form in the window. */
export const SUBMISSION_LIMIT = 5;
export const SUBMISSION_WINDOW_MINUTES = 10;

/**
 * Who sent a reply, for rate limiting: a hash of the IP and the form, never
 * the IP itself. Without an IP (no proxy header), all such replies share
 * one bucket, so the limit still holds.
 */
export function senderHash(ip: string | null, scope: string): string {
  return sha256Hex(`${scope}:${ip ?? "no-ip"}`);
}

export async function createForm(db: AnyDb, workspaceId: string, kind: FormKind) {
  const [form] = await db
    .insert(forms)
    .values({
      workspaceId,
      kind,
      name: kind === "lead" ? "Inquiry form" : "Questionnaire",
      title: kind === "lead" ? "Tell us about your event" : "A few questions before the day",
      intro:
        kind === "lead"
          ? "Share a few details and we'll reply within two working days."
          : "Your answers help us plan. It takes about five minutes.",
      thankYou: kind === "lead" ? "Thanks, we have your details and will be in touch soon." : null,
      fields: starterFields(kind),
      token: newPublicToken(),
    })
    .returning();
  return form!;
}

export async function listForms(db: AnyDb, workspaceId: string) {
  const subs = db
    .select({ formId: formSubmissions.formId, n: count().as("n") })
    .from(formSubmissions)
    .where(eq(formSubmissions.workspaceId, workspaceId))
    .groupBy(formSubmissions.formId)
    .as("subs");
  return db
    .select({
      id: forms.id,
      kind: forms.kind,
      name: forms.name,
      title: forms.title,
      updatedAt: forms.updatedAt,
      fieldCount: sql<number>`jsonb_array_length(${forms.fields})`.mapWith(Number),
      submissions: sql<number>`coalesce(${subs.n}, 0)`.mapWith(Number),
    })
    .from(forms)
    .leftJoin(subs, eq(subs.formId, forms.id))
    .where(and(eq(forms.workspaceId, workspaceId), isNull(forms.archivedAt)))
    .orderBy(forms.kind, desc(forms.updatedAt));
}

export async function getForm(db: AnyDb, workspaceId: string, formId: string) {
  if (!isUuid(formId)) return null;
  const [form] = await db
    .select()
    .from(forms)
    .where(and(eq(forms.workspaceId, workspaceId), eq(forms.id, formId)));
  if (!form) return null;
  return { ...form, fields: parseFields(form.fields) };
}

export async function updateFormDetails(
  db: AnyDb,
  workspaceId: string,
  formId: string,
  input: { name: string; title: string; intro: string | null; thankYou: string | null },
) {
  const [row] = await db
    .update(forms)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(forms.workspaceId, workspaceId), eq(forms.id, formId)))
    .returning({ id: forms.id });
  return Boolean(row);
}

/**
 * Drops conditions that no longer make sense (source moved below, removed,
 * or option gone) and keeps lead-form name and email required and always
 * shown, so a broken form can't be saved.
 */
export function sanitizeFields(kind: FormKind, fields: FormField[]): FormField[] {
  const out = fields.map((f) => ({ ...f }));
  const seen = new Set<MapTarget>();
  for (const field of out) {
    if (!hasOptions(field.type)) field.options = [];
    if (kind !== "lead" || (field.mapTo && seen.has(field.mapTo))) field.mapTo = null;
    // A "phone" question changed to a date no longer fills the phone number.
    if (field.mapTo && !MAP_TYPES[field.mapTo].includes(field.type)) field.mapTo = null;
    if (field.mapTo) seen.add(field.mapTo);
    if (field.mapTo && LOCKED_TARGETS.includes(field.mapTo)) {
      field.required = true;
      field.showIf = null;
    }
    if (field.showIf) {
      const source = conditionSources(out, field.id).find((s) => s.id === field.showIf!.fieldId);
      if (!source || !source.options.includes(field.showIf.equals)) field.showIf = null;
    }
  }
  return out;
}

async function saveFields(
  db: AnyDb,
  workspaceId: string,
  formId: string,
  change: (fields: FormField[], kind: FormKind) => FormField[] | string,
): Promise<Result> {
  return db.transaction(async (tx) => {
    const [form] = await tx
      .select()
      .from(forms)
      .where(and(eq(forms.workspaceId, workspaceId), eq(forms.id, formId)))
      .for("update");
    if (!form) return { ok: false, error: "That form no longer exists." };
    const next = change(parseFields(form.fields), form.kind);
    if (typeof next === "string") return { ok: false, error: next };
    await tx
      .update(forms)
      .set({ fields: sanitizeFields(form.kind, next), updatedAt: new Date() })
      .where(eq(forms.id, form.id));
    return { ok: true, value: undefined };
  });
}

export type FieldInput = {
  type: FieldType;
  label: string;
  help: string | null;
  required: boolean;
  options: string[];
  showIf: { fieldId: string; equals: string } | null;
};

export function addField(db: AnyDb, workspaceId: string, formId: string, input: FieldInput) {
  return saveFields(db, workspaceId, formId, (fields) => {
    if (fields.length >= MAX_FIELDS) return `A form can have up to ${MAX_FIELDS} questions.`;
    return [...fields, { id: newFieldId(), mapTo: null, ...input }];
  });
}

export function updateField(
  db: AnyDb,
  workspaceId: string,
  formId: string,
  fieldId: string,
  input: FieldInput,
) {
  return saveFields(db, workspaceId, formId, (fields) => {
    const field = fields.find((f) => f.id === fieldId);
    if (!field) return "That question no longer exists.";
    const locked = field.mapTo !== null && LOCKED_TARGETS.includes(field.mapTo);
    // Locked fields keep their type: the inquiry needs a name and an email.
    const type = locked ? field.type : input.type;
    return fields.map((f) => (f.id === fieldId ? { ...f, ...input, type } : f));
  });
}

export function moveField(
  db: AnyDb,
  workspaceId: string,
  formId: string,
  fieldId: string,
  direction: "up" | "down",
) {
  return saveFields(db, workspaceId, formId, (fields) => {
    const i = fields.findIndex((f) => f.id === fieldId);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= fields.length) return fields;
    const next = [...fields];
    [next[i], next[j]] = [next[j]!, next[i]!];
    return next;
  });
}

export function removeField(db: AnyDb, workspaceId: string, formId: string, fieldId: string) {
  return saveFields(db, workspaceId, formId, (fields) => {
    const field = fields.find((f) => f.id === fieldId);
    if (!field) return fields;
    if (field.mapTo && LOCKED_TARGETS.includes(field.mapTo)) {
      return "Lead forms always ask for a name and an email.";
    }
    return fields.filter((f) => f.id !== fieldId);
  });
}

/** Deletes a form nobody has answered; otherwise archives it so old answers keep their form. */
export async function removeForm(db: AnyDb, workspaceId: string, formId: string) {
  return db.transaction(async (tx) => {
    const [used] = await tx
      .select({ n: count() })
      .from(formSubmissions)
      .where(and(eq(formSubmissions.workspaceId, workspaceId), eq(formSubmissions.formId, formId)));
    const [sent] = await tx
      .select({ n: count() })
      .from(formRequests)
      .where(and(eq(formRequests.workspaceId, workspaceId), eq(formRequests.formId, formId)));
    const where = and(eq(forms.workspaceId, workspaceId), eq(forms.id, formId));
    if ((used?.n ?? 0) > 0 || (sent?.n ?? 0) > 0) {
      await tx.update(forms).set({ archivedAt: new Date() }).where(where);
      return "archived" as const;
    }
    await tx.delete(forms).where(where);
    return "deleted" as const;
  });
}

export async function listSubmissions(db: AnyDb, workspaceId: string, formId: string, limit = 20) {
  return db
    .select({
      id: formSubmissions.id,
      createdAt: formSubmissions.createdAt,
      projectId: formSubmissions.projectId,
      projectTitle: projects.title,
      clientName: clients.name,
    })
    .from(formSubmissions)
    .leftJoin(
      projects,
      and(
        eq(projects.workspaceId, formSubmissions.workspaceId),
        eq(projects.id, formSubmissions.projectId),
      ),
    )
    .leftJoin(
      clients,
      and(
        eq(clients.workspaceId, formSubmissions.workspaceId),
        eq(clients.id, formSubmissions.clientId),
      ),
    )
    .where(and(eq(formSubmissions.workspaceId, workspaceId), eq(formSubmissions.formId, formId)))
    .orderBy(desc(formSubmissions.createdAt))
    .limit(limit);
}

/** A live lead form for its public page. Everything about the workspace comes from the token. */
export async function getLeadFormByToken(db: AnyDb, token: string) {
  if (!isPublicToken(token)) return null;
  const [row] = await db
    .select({ form: forms, studioName: workspaces.name, timezone: workspaces.timezone })
    .from(forms)
    .innerJoin(workspaces, eq(workspaces.id, forms.workspaceId))
    .where(and(eq(forms.token, token), eq(forms.kind, "lead"), isNull(forms.archivedAt)));
  if (!row) return null;
  return { ...row, form: { ...row.form, fields: parseFields(row.form.fields) } };
}

export type LeadSubmission =
  | {
      ok: true;
      workspaceId: string;
      formName: string;
      clientId: string;
      clientName: string;
      clientEmail: string;
      projectId: string;
      projectTitle: string;
      lines: { label: string; value: string }[];
    }
  | { ok: false; reason: "not_found" | "rate_limited" }
  | { ok: false; reason: "invalid"; errors: Record<string, string> };

/**
 * A lead form was sent: creates (or reuses, by email) the client, opens a
 * project in the inquiry stage, keeps the answers and records the activity.
 * One transaction.
 */
export async function submitLeadForm(
  db: AnyDb,
  token: string,
  raw: FormAnswers,
  options: { ip: string | null; now?: Date },
): Promise<LeadSubmission> {
  const found = await getLeadFormByToken(db, token);
  if (!found) return { ok: false, reason: "not_found" };
  const { form } = found;
  const now = options.now ?? new Date();
  const hash = senderHash(options.ip, form.id);
  const since = new Date(now.getTime() - SUBMISSION_WINDOW_MINUTES * 60_000);
  const [recent] = await db
    .select({ n: count() })
    .from(formSubmissions)
    .where(and(eq(formSubmissions.senderHash, hash), gte(formSubmissions.createdAt, since)));
  if ((recent?.n ?? 0) >= SUBMISSION_LIMIT) return { ok: false, reason: "rate_limited" };

  const result = validateAnswers(form.fields, raw);
  if (!result.ok) return { ok: false, reason: "invalid", errors: result.errors };
  const { answers } = result;
  const mapped = (target: MapTarget) => {
    const field = form.fields.find((f) => f.mapTo === target);
    const value = field ? answers[field.id] : undefined;
    return typeof value === "string" && value ? value : null;
  };
  const name = mapped("name") ?? "New contact";
  const email = (mapped("email") ?? "").toLowerCase();
  const message = mapped("message");
  const lines = form.fields
    .filter((f) => answers[f.id] !== undefined)
    .map((f) => ({ label: f.label, value: answerText(answers[f.id]) }));
  const extra = form.fields.filter(
    (f) => answers[f.id] !== undefined && (f.mapTo === null || f.mapTo === "message"),
  );

  return db.transaction(async (tx) => {
    const workspaceId = form.workspaceId;
    // Someone who has been in touch before keeps one client record.
    let [client] = email
      ? await tx
          .select()
          .from(clients)
          .where(and(eq(clients.workspaceId, workspaceId), sql`lower(${clients.email}) = ${email}`))
          .limit(1)
      : [];
    if (!client) {
      [client] = await tx
        .insert(clients)
        .values({ workspaceId, name, email: email || null, phone: mapped("phone") })
        .returning();
      await recordActivity(tx, workspaceId, {
        clientId: client!.id,
        kind: "client_created",
        data: { name: client!.name },
      });
    }
    const title = `Inquiry from ${name}`;
    const [project] = await tx
      .insert(projects)
      .values({
        workspaceId,
        clientId: client!.id,
        title: title.slice(0, 200),
        eventDate: mapped("eventDate"),
        stage: "inquiry",
      })
      .returning();
    await recordActivity(tx, workspaceId, {
      clientId: client!.id,
      projectId: project!.id,
      kind: "project_created",
      data: { title: project!.title, stage: "inquiry" },
    });
    const [submission] = await tx
      .insert(formSubmissions)
      .values({
        workspaceId,
        formId: form.id,
        clientId: client!.id,
        projectId: project!.id,
        fields: form.fields,
        answers,
        senderHash: hash,
        createdAt: now,
      })
      .returning({ id: formSubmissions.id });
    if (extra.length) {
      const body = extra
        .map((f) =>
          f.mapTo === "message"
            ? answerText(answers[f.id])
            : `${f.label}\n${answerText(answers[f.id])}`,
        )
        .join("\n\n");
      await tx.insert(notes).values({
        workspaceId,
        clientId: client!.id,
        projectId: project!.id,
        source: form.name,
        body: body.slice(0, 10_000),
      });
    }
    await recordActivity(tx, workspaceId, {
      clientId: client!.id,
      projectId: project!.id,
      kind: "form_submitted",
      data: {
        formName: form.name,
        submissionId: submission!.id,
        ...(message ? { excerpt: excerpt(message) } : {}),
      },
    });
    return {
      ok: true,
      workspaceId,
      formName: form.name,
      clientId: client!.id,
      clientName: client!.name,
      clientEmail: email,
      projectId: project!.id,
      projectTitle: project!.title,
      lines,
    } as const;
  });
}
