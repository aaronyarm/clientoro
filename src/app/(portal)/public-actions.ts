"use server";

import { redirect } from "next/navigation";
import type { PublicFormState } from "@/components/forms/form-renderer";
import { getDb } from "@/db/client";
import {
  bookingConfirmedEmail,
  newBookingEmail,
  newInquiryEmail,
  questionnaireAnsweredEmail,
} from "@/emails/inquiries";
import { fieldErrors } from "@/lib/crm/validation";
import { getMailer } from "@/lib/email/server";
import { answersFromFormData } from "@/lib/forms/fields";
import { getLeadFormByToken, submitLeadForm } from "@/lib/forms/forms";
import { getRequestByToken, submitQuestionnaire } from "@/lib/forms/questionnaires";
import { publicUrl } from "@/lib/public-url";
import { requestMeta } from "@/lib/request-meta";
import { bookingInputSchema, bookSlot } from "@/lib/scheduling/bookings";
import { bookingIcs, formatSlot } from "@/lib/scheduling/ics";
import { calendarAccess } from "@/lib/scheduling/server";
import { ownerEmails } from "@/lib/workspaces";

// Public actions for lead forms, questionnaires and booking pages. The token,
// bound on the server page, is the only identifier the browser supplies.

/** Bots fill every input, including the hidden one people never see. */
function isBot(formData: FormData): boolean {
  const trap = formData.get("website");
  return typeof trap === "string" && trap.trim() !== "";
}

async function notify(task: () => Promise<void>, what: string) {
  try {
    await task();
  } catch (error) {
    console.error(
      `Could not send the ${what} email:`,
      error instanceof Error ? error.message : error,
    );
  }
}

export async function submitLeadFormAction(
  token: string,
  _: PublicFormState,
  formData: FormData,
): Promise<PublicFormState> {
  if (isBot(formData)) return { done: true };
  const db = getDb();
  const found = await getLeadFormByToken(db, token);
  if (!found) return { error: "This form isn't taking replies any more." };
  const { ipAddress } = await requestMeta();
  const result = await submitLeadForm(db, token, answersFromFormData(found.form.fields, formData), {
    ip: ipAddress,
  });
  if (!result.ok) {
    if (result.reason === "invalid") {
      return { fieldErrors: result.errors, error: "Check the highlighted answers." };
    }
    if (result.reason === "rate_limited") {
      return {
        error: "Lots of replies came from here just now. Wait a few minutes and try again.",
      };
    }
    return { error: "This form isn't taking replies any more." };
  }
  await notify(async () => {
    const to = await ownerEmails(db, result.workspaceId);
    if (to.length === 0) return;
    const email = await newInquiryEmail({
      studioName: found.studioName,
      clientName: result.clientName,
      formName: result.formName,
      lines: result.lines,
      url: publicUrl(`/app/projects/${result.projectId}`),
    });
    await getMailer().send({ to, ...email, replyTo: result.clientEmail || undefined });
  }, "new inquiry");
  return { done: true };
}

export async function submitQuestionnaireAction(
  token: string,
  _: PublicFormState,
  formData: FormData,
): Promise<PublicFormState> {
  if (isBot(formData)) return { done: true };
  const db = getDb();
  const found = await getRequestByToken(db, token);
  if (!found) return { error: "This questionnaire is no longer available." };
  const result = await submitQuestionnaire(
    db,
    token,
    answersFromFormData(found.request.fields, formData),
  );
  if (!result.ok) {
    if (result.reason === "invalid") {
      return { fieldErrors: result.errors, error: "Check the highlighted answers." };
    }
    if (result.reason === "already_completed") return { done: true };
    return { error: "This questionnaire is no longer available." };
  }
  await notify(async () => {
    const to = await ownerEmails(db, result.workspaceId);
    if (to.length === 0) return;
    const email = await questionnaireAnsweredEmail({
      studioName: found.studioName,
      clientName: result.clientName,
      title: result.title,
      url: publicUrl(`/app/questionnaires/${result.requestId}`),
    });
    await getMailer().send({ to, ...email });
  }, "questionnaire answered");
  return { done: true };
}

export async function bookSlotAction(
  token: string,
  start: string,
  _: PublicFormState,
  formData: FormData,
): Promise<PublicFormState> {
  if (isBot(formData)) return { error: "That time can't be booked." };
  const parsed = bookingInputSchema.safeParse({
    start,
    name: formData.get("name") ?? "",
    email: formData.get("email") ?? "",
    notes: (formData.get("notes") as string | null)?.trim() || null,
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const db = getDb();
  const { ipAddress } = await requestMeta();
  const result = await bookSlot(db, token, parsed.data, calendarAccess(), { ip: ipAddress });
  if (!result.ok) {
    return {
      error:
        result.reason === "taken"
          ? "Someone just took that time, or it's no longer open. Pick another."
          : result.reason === "rate_limited"
            ? "Several bookings came from here just now. Wait a while, or contact the studio directly."
            : "This booking page isn't taking bookings any more.",
    };
  }
  const { link, studioName } = result;
  const when = formatSlot(result.start, link.timezone);
  await notify(async () => {
    const mailer = getMailer();
    const ics = bookingIcs({
      uid: result.bookingId,
      start: result.start,
      end: result.end,
      summary: `${link.title} with ${studioName}`,
      description: link.description,
      location: link.location,
    });
    const confirmation = await bookingConfirmedEmail({
      studioName,
      name: parsed.data.name,
      title: link.title,
      when,
      location: link.location,
    });
    await mailer.send({
      to: parsed.data.email,
      ...confirmation,
      attachments: [
        {
          filename: "booking.ics",
          content: new TextEncoder().encode(ics),
          contentType: "text/calendar",
        },
      ],
    });
    const to = await ownerEmails(db, result.workspaceId);
    if (to.length) {
      const studioEmail = await newBookingEmail({
        studioName,
        name: parsed.data.name,
        email: parsed.data.email,
        title: link.title,
        when,
        notes: parsed.data.notes,
        url: publicUrl("/app/scheduling"),
      });
      await mailer.send({ to, ...studioEmail, replyTo: parsed.data.email });
    }
  }, "booking");
  redirect(`/b/${token}?booked=${result.bookingId}`);
}
