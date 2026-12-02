"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { questionnaireRequestEmail } from "@/emails/inquiries";
import type { FormState } from "@/lib/crm/form-state";
import { fieldErrors } from "@/lib/crm/validation";
import { getMailer } from "@/lib/email/server";
import { FIELD_TYPES, hasOptions, type FieldType } from "@/lib/forms/fields";
import {
  addField,
  createForm,
  moveField,
  removeField,
  removeForm,
  updateField,
  updateFormDetails,
  type FieldInput,
} from "@/lib/forms/forms";
import { sendQuestionnaire } from "@/lib/forms/questionnaires";
import { publicUrl } from "@/lib/public-url";
import {
  bookingLinkInputSchema,
  cancelBooking,
  createBookingLink,
  disconnectCalendar,
  removeBookingLink,
  updateBookingLink,
} from "@/lib/scheduling/bookings";
import { revokeGoogleToken } from "@/lib/scheduling/calendar";
import { parseEncryptionKey } from "@/lib/crypto";
import { requireStudioContext, requireWritableStudio } from "@/lib/session";

// Every action resolves the workspace from the session. Ids from the page are
// only ever looked up inside that workspace.

/** allowReadOnly: only for actions that take access away (disconnecting an account). */
async function studio(allowReadOnly = false) {
  const { user, workspace } = await (allowReadOnly
    ? requireStudioContext()
    : requireWritableStudio());
  return { db: getDb(), user, workspace, workspaceId: workspace.id };
}

const text = (formData: FormData, name: string) => {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
};
const optional = (formData: FormData, name: string) => text(formData, name) || null;

// --- Forms ------------------------------------------------------------------

export async function createFormAction(kind: "lead" | "questionnaire") {
  const { db, workspaceId } = await studio();
  const form = await createForm(db, workspaceId, kind);
  redirect(`/app/forms/${form.id}`);
}

const detailsSchema = z.object({
  name: z.string().trim().min(1, "Give the form a name.").max(120),
  title: z.string().trim().min(1, "Add a heading for the client.").max(200),
  intro: z.string().trim().max(2000).nullable(),
  thankYou: z.string().trim().max(1000).nullable(),
});

export async function updateFormDetailsAction(
  formId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const parsed = detailsSchema.safeParse({
    name: text(formData, "name"),
    title: text(formData, "title"),
    intro: optional(formData, "intro"),
    thankYou: optional(formData, "thankYou"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  if (!(await updateFormDetails(db, workspaceId, formId, parsed.data))) {
    return { error: "That form no longer exists." };
  }
  refresh();
  return null;
}

/** Reads one question from the builder's form. Options are one per line. */
function fieldInput(formData: FormData): FieldInput | Record<string, string> {
  const type = text(formData, "type") as FieldType;
  const label = text(formData, "label");
  const options = [
    ...new Set(
      text(formData, "options")
        .split(/\r?\n/)
        .map((o) => o.trim())
        .filter(Boolean),
    ),
  ];
  const errors: Record<string, string> = {};
  if (!FIELD_TYPES.includes(type)) errors.type = "Choose a kind of question.";
  if (!label) errors.label = "Write the question.";
  else if (label.length > 200) errors.label = "Keep the question under 200 characters.";
  if (hasOptions(type) && options.length < 2)
    errors.options = "Add at least two choices, one per line.";
  if (options.length > 30 || options.some((o) => o.length > 120)) {
    errors.options = "Up to 30 choices, each under 120 characters.";
  }
  if (Object.keys(errors).length) return errors;
  // "Show only when" posts "<fieldId>::<choice>", or nothing for always.
  const [source, ...rest] = text(formData, "showIf").split("::");
  const equals = rest.join("::");
  return {
    type,
    label,
    help: optional(formData, "help")?.slice(0, 500) ?? null,
    required: formData.get("required") === "on",
    options: hasOptions(type) ? options : [],
    showIf: source && equals ? { fieldId: source, equals } : null,
  };
}

const isInput = (v: FieldInput | Record<string, string>): v is FieldInput => "required" in v;

export async function addFieldAction(
  formId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const input = fieldInput(formData);
  if (!isInput(input)) return { fieldErrors: input };
  const result = await addField(db, workspaceId, formId, input);
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

export async function updateFieldAction(
  formId: string,
  fieldId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const input = fieldInput(formData);
  if (!isInput(input)) return { fieldErrors: input };
  const result = await updateField(db, workspaceId, formId, fieldId, input);
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

export async function moveFieldAction(formId: string, fieldId: string, direction: "up" | "down") {
  const { db, workspaceId } = await studio();
  await moveField(db, workspaceId, formId, fieldId, direction);
  refresh();
}

export async function removeFieldAction(formId: string, fieldId: string) {
  const { db, workspaceId } = await studio();
  // Name and email on a lead form have no remove button; the data layer refuses them too.
  await removeField(db, workspaceId, formId, fieldId);
  refresh();
}

export async function removeFormAction(formId: string): Promise<FormState> {
  const { db, workspaceId } = await studio();
  await removeForm(db, workspaceId, formId);
  redirect("/app/forms");
}

// --- Questionnaires ---------------------------------------------------------

export async function sendQuestionnaireAction(
  projectId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, user, workspace, workspaceId } = await studio();
  const result = await sendQuestionnaire(
    db,
    workspaceId,
    user.id,
    projectId,
    text(formData, "formId"),
  );
  if (!result.ok) return { error: result.error };
  if (result.client.email) {
    try {
      const email = await questionnaireRequestEmail({
        studioName: workspace.name,
        clientName: result.client.name,
        title: result.request.title,
        url: publicUrl(`/p/questionnaire/${result.request.token}`),
      });
      await getMailer().send({ to: result.client.email, ...email });
    } catch (error) {
      console.error(
        "Could not email the questionnaire:",
        error instanceof Error ? error.message : error,
      );
    }
  }
  redirect(`/app/questionnaires/${result.request.id}`);
}

// --- Scheduling -------------------------------------------------------------

export async function createBookingLinkAction() {
  const { db, workspaceId } = await studio();
  const link = await createBookingLink(db, workspaceId);
  redirect(`/app/scheduling/${link.id}`);
}

export async function updateBookingLinkAction(
  linkId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const hours = [0, 1, 2, 3, 4, 5, 6]
    .filter((day) => formData.get(`day${day}`) === "on")
    .map((day) => ({
      day,
      start: text(formData, `start${day}`),
      end: text(formData, `end${day}`),
    }));
  const parsed = bookingLinkInputSchema.safeParse({
    title: text(formData, "title"),
    description: optional(formData, "description"),
    durationMinutes: text(formData, "durationMinutes"),
    bufferBeforeMinutes: text(formData, "bufferBeforeMinutes") || "0",
    bufferAfterMinutes: text(formData, "bufferAfterMinutes") || "0",
    minNoticeHours: text(formData, "minNoticeHours") || "0",
    maxDaysAhead: text(formData, "maxDaysAhead"),
    timezone: text(formData, "timezone"),
    location: optional(formData, "location"),
    hours,
    createsProject: formData.get("createsProject") === "on",
    active: formData.get("active") === "on",
  });
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    if (errors.hours)
      errors.hours = parsed.error.issues.find((i) => i.path[0] === "hours")!.message;
    return { fieldErrors: errors, error: errors.hours };
  }
  if (!(await updateBookingLink(db, workspaceId, linkId, parsed.data))) {
    return { error: "That booking link no longer exists." };
  }
  refresh();
  return null;
}

export async function removeBookingLinkAction(linkId: string): Promise<FormState> {
  const { db, workspaceId } = await studio();
  await removeBookingLink(db, workspaceId, linkId);
  redirect("/app/scheduling");
}

export async function cancelBookingAction(bookingId: string): Promise<FormState> {
  const { db, user, workspaceId } = await studio();
  const booking = await cancelBooking(db, workspaceId, user.id, bookingId);
  if (!booking) return { error: "That booking was already cancelled." };
  refresh();
  return null;
}

export async function disconnectCalendarAction(): Promise<FormState> {
  const { db, workspaceId } = await studio(true);
  const token = await disconnectCalendar(
    db,
    parseEncryptionKey(process.env.ENCRYPTION_KEY),
    workspaceId,
  );
  if (token) await revokeGoogleToken(token).catch(() => undefined);
  refresh();
  return null;
}
