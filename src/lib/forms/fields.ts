import { z } from "zod";
import type { FormAnswers, FormFieldRecord } from "@/db/schema";

/**
 * Form fields and answers. Pure module: the client renderer and the server
 * both use `visibleFields`, so a field the client can't see is never
 * required and its answer is never stored.
 */

export const FIELD_TYPES = [
  "text",
  "textarea",
  "email",
  "phone",
  "date",
  "number",
  "select",
  "checkboxes",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: "Short answer",
  textarea: "Paragraph",
  email: "Email",
  phone: "Phone",
  date: "Date",
  number: "Number",
  select: "Choose one",
  checkboxes: "Choose several",
};

/** Lead-form fields that fill the new client and project. */
export const MAP_TARGETS = ["name", "email", "phone", "eventDate", "message"] as const;
export type MapTarget = (typeof MAP_TARGETS)[number];
/** The answer types each target accepts; a mapping is dropped when the type no longer fits. */
export const MAP_TYPES: Record<MapTarget, readonly FieldType[]> = {
  name: ["text"],
  email: ["email"],
  phone: ["phone", "text"],
  eventDate: ["date"],
  message: ["textarea", "text"],
};
/** These two must exist on every lead form, always shown and required. */
export const LOCKED_TARGETS: readonly MapTarget[] = ["name", "email"];

export const MAX_FIELDS = 40;
export const MAX_OPTIONS = 30;
const MAX_TEXT = 5000;
const MAX_SHORT = 300;

export type FormField = Omit<FormFieldRecord, "type" | "mapTo"> & {
  type: FieldType;
  mapTo: MapTarget | null;
};

export const formFieldSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{6,16}$/),
  type: z.enum(FIELD_TYPES),
  label: z.string().trim().min(1).max(200),
  help: z.string().trim().max(500).nullable(),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(120)).max(MAX_OPTIONS),
  mapTo: z.enum(MAP_TARGETS).nullable(),
  showIf: z.object({ fieldId: z.string(), equals: z.string().max(120) }).nullable(),
});
export const formFieldsSchema = z.array(formFieldSchema).max(MAX_FIELDS);

export function hasOptions(type: FieldType): boolean {
  return type === "select" || type === "checkboxes";
}

/** Fields a condition can point at: earlier fields with options. Keeps conditions acyclic. */
export function conditionSources(fields: FormField[], fieldId: string): FormField[] {
  const index = fields.findIndex((f) => f.id === fieldId);
  return fields.slice(0, index < 0 ? fields.length : index).filter((f) => hasOptions(f.type));
}

function matches(answer: string | string[] | undefined, equals: string): boolean {
  if (answer === undefined) return false;
  return Array.isArray(answer) ? answer.includes(equals) : answer === equals;
}

/**
 * The fields shown for these answers. A field with a condition is shown when
 * its source field is shown and answered with the value. A condition that
 * points at a missing, later or option-less field hides the field.
 */
export function visibleFields(fields: FormField[], answers: FormAnswers): FormField[] {
  const shown = new Set<string>();
  const out: FormField[] = [];
  fields.forEach((field, index) => {
    if (field.showIf) {
      const source = fields.findIndex((f) => f.id === field.showIf!.fieldId);
      if (source < 0 || source >= index || !shown.has(field.showIf.fieldId)) return;
      if (!matches(answers[field.showIf.fieldId], field.showIf.equals)) return;
    }
    shown.add(field.id);
    out.push(field);
  });
  return out;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type AnswerResult =
  { ok: true; answers: FormAnswers } | { ok: false; errors: Record<string, string> };

/**
 * Checks raw answers (as posted) against the fields. Only visible fields are
 * kept; hidden fields are neither required nor stored.
 */
export function validateAnswers(fields: FormField[], raw: FormAnswers): AnswerResult {
  // Normalise first so conditions see the same values the client did.
  const clean: FormAnswers = {};
  for (const field of fields) {
    const value = raw[field.id];
    if (field.type === "checkboxes") {
      const list = (Array.isArray(value) ? value : value ? [value] : [])
        .map((v) => v.trim())
        .filter(Boolean);
      clean[field.id] = [...new Set(list)];
    } else {
      clean[field.id] = (Array.isArray(value) ? (value[0] ?? "") : (value ?? "")).trim();
    }
  }

  const errors: Record<string, string> = {};
  const answers: FormAnswers = {};
  for (const field of visibleFields(fields, clean)) {
    const value = clean[field.id]!;
    const empty = Array.isArray(value) ? value.length === 0 : value === "";
    if (empty) {
      if (field.required) errors[field.id] = "This one is required.";
      continue;
    }
    const error = checkValue(field, value);
    if (error) errors[field.id] = error;
    else answers[field.id] = value;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, answers };
}

function checkValue(field: FormField, value: string | string[]): string | null {
  if (Array.isArray(value)) {
    return value.every((v) => field.options.includes(v)) ? null : "Choose from the list.";
  }
  const max = field.type === "textarea" ? MAX_TEXT : MAX_SHORT;
  if (value.length > max) return `Keep it under ${max} characters.`;
  switch (field.type) {
    case "email":
      return EMAIL.test(value) ? null : "Enter an email address like name@example.com.";
    case "phone":
      return /^[+()\d\s.-]{5,40}$/.test(value) ? null : "Enter a phone number.";
    case "date": {
      if (!DATE.test(value)) return "Enter a date.";
      const d = new Date(`${value}T00:00:00Z`);
      return Number.isNaN(+d) || d.toISOString().slice(0, 10) !== value ? "Enter a date." : null;
    }
    case "number":
      return /^-?\d+(\.\d+)?$/.test(value) ? null : "Enter a number.";
    case "select":
      return field.options.includes(value) ? null : "Choose from the list.";
    default:
      return null;
  }
}

/** Reads every `f_<fieldId>` entry from posted form data. */
export function answersFromFormData(fields: FormField[], formData: FormData): FormAnswers {
  const raw: FormAnswers = {};
  for (const field of fields) {
    const values = formData
      .getAll(`f_${field.id}`)
      .filter((v): v is string => typeof v === "string");
    raw[field.id] = field.type === "checkboxes" ? values : (values[0] ?? "");
  }
  return raw;
}

/** Answers as text, for emails and notes. */
export function answerText(value: string | string[] | undefined): string {
  if (value === undefined) return "";
  return Array.isArray(value) ? value.join(", ") : value;
}

export function newFieldId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return (
    Array.from(bytes, (b) => (b % 36).toString(36)).join("") + Date.now().toString(36).slice(-4)
  );
}

export function parseFields(value: unknown): FormField[] {
  const parsed = formFieldsSchema.safeParse(value);
  return parsed.success ? (parsed.data as FormField[]) : [];
}

/** The starting fields of a new form. */
export function starterFields(kind: "lead" | "questionnaire"): FormField[] {
  const f = (type: FieldType, label: string, extra: Partial<FormField> = {}): FormField => ({
    id: newFieldId(),
    type,
    label,
    help: null,
    required: false,
    options: [],
    mapTo: null,
    showIf: null,
    ...extra,
  });
  if (kind === "lead") {
    return [
      f("text", "Your name", { required: true, mapTo: "name" }),
      f("email", "Email", { required: true, mapTo: "email" }),
      f("phone", "Phone", { mapTo: "phone" }),
      f("date", "Event date", { mapTo: "eventDate" }),
      f("textarea", "Tell us about your plans", { mapTo: "message" }),
    ];
  }
  return [
    f("text", "Who should we ask for on the day?", { required: true }),
    f("textarea", "Anything we should know?"),
  ];
}
