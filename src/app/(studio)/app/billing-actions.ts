"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { connectStripe, disconnectStripe, setWebhookSecret } from "@/lib/billing/connection";
import {
  addInvoiceLine,
  createInvoice,
  deleteDraftInvoice,
  getInvoice,
  removeInvoiceLine,
  sendInvoice,
  updateInvoice,
  voidInvoice,
} from "@/lib/billing/invoices";
import { emailInvoice } from "@/lib/billing/notify";
import { billingConfig } from "@/lib/billing/server";
import { invoiceInputSchema } from "@/lib/billing/validation";
import type { FormState } from "@/lib/crm/form-state";
import { fieldErrors } from "@/lib/crm/validation";
import { lineInputSchema } from "@/lib/docs/validation";
import { getMailer } from "@/lib/email/server";
import { parseMoney } from "@/lib/money";
import { publicUrl } from "@/lib/public-url";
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

function entries(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData) if (typeof value === "string") out[key] = value;
  return out;
}

const NOT_FOUND: FormState = { error: "That record no longer exists in this studio." };

// --- Stripe connection (the studio's own account and key) ------------------

export async function connectStripeAction(_: FormState, formData: FormData): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const config = billingConfig();
  if (!config.ready) {
    return { error: "This server can't store payment keys yet: ENCRYPTION_KEY is not set." };
  }
  const data = entries(formData);
  let result;
  try {
    result = await connectStripe(db, config.factory, config.key, workspaceId, {
      secretKey: data.secretKey ?? "",
      webhookSecret: data.webhookSecret ?? null,
      webhookUrl: (token) => publicUrl(`/api/stripe/webhook/${token}`),
    });
  } catch (error) {
    console.error("[stripe] connect failed:", (error as Error).message);
    return { error: "Stripe didn't respond. Try again in a minute." };
  }
  if (!result.ok) {
    return result.field
      ? { fieldErrors: { [result.field]: result.error } }
      : { error: result.error };
  }
  refresh();
  return null;
}

export async function saveWebhookSecretAction(
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const config = billingConfig();
  if (!config.ready) return { error: "ENCRYPTION_KEY is not set on this server." };
  const result = await setWebhookSecret(
    db,
    config.key,
    workspaceId,
    String(formData.get("webhookSecret") ?? ""),
  );
  if (!result.ok) return { fieldErrors: { webhookSecret: result.error } };
  refresh();
  return null;
}

export async function disconnectStripeAction(): Promise<FormState> {
  const { db, workspaceId } = await studio(true);
  const config = billingConfig();
  if (config.ready) await disconnectStripe(db, config.factory, config.key, workspaceId);
  refresh();
  return null;
}

// --- Invoices ------------------------------------------------------------

export async function createInvoiceAction(projectId: string) {
  const { db, workspaceId } = await studio();
  const invoice = await createInvoice(db, workspaceId, projectId);
  if (!invoice) redirect("/app/projects");
  redirect(`/app/invoices/${invoice.id}`);
}

export async function updateInvoiceAction(
  invoiceId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const detail = await getInvoice(db, workspaceId, invoiceId);
  if (!detail) return NOT_FOUND;
  const data = entries(formData);
  const feeRaw = (data.lateFeeAmount ?? "").trim();
  const fee = feeRaw === "" ? null : parseMoney(feeRaw, detail.invoice.currency);
  if (feeRaw !== "" && (fee === null || fee <= 0)) {
    return {
      fieldErrors: { lateFeeAmount: "Enter an amount like 50 or 50.00, or leave it empty." },
    };
  }
  const parsed = invoiceInputSchema.safeParse({ ...data, lateFeeAmount: fee });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const updated = await updateInvoice(db, workspaceId, invoiceId, parsed.data);
  if (!updated) return { error: "Only a draft invoice can be changed." };
  refresh();
  return null;
}

export async function addInvoiceLineAction(
  invoiceId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const detail = await getInvoice(db, workspaceId, invoiceId);
  if (!detail) return NOT_FOUND;
  const data = entries(formData);
  const amount = parseMoney(data.price ?? "", detail.invoice.currency);
  const parsed = lineInputSchema.safeParse({ ...data, unitAmount: amount ?? 0 });
  if (!parsed.success || amount === null) {
    return {
      fieldErrors: {
        ...(parsed.success ? {} : fieldErrors(parsed.error)),
        ...(amount === null ? { price: "Enter an amount like 1250 or 1250.00." } : {}),
      },
    };
  }
  if (!(await addInvoiceLine(db, workspaceId, invoiceId, parsed.data))) {
    return { error: "Only a draft invoice can be changed." };
  }
  refresh();
  return null;
}

export async function removeInvoiceLineAction(invoiceId: string, lineId: string) {
  const { db, workspaceId } = await studio();
  await removeInvoiceLine(db, workspaceId, invoiceId, lineId);
  refresh();
}

export async function sendInvoiceAction(invoiceId: string): Promise<FormState> {
  const { db, user, workspace } = await studio();
  const result = await sendInvoice(db, workspace.id, user.id, invoiceId);
  if (!result.ok) return { error: result.error };
  try {
    await emailInvoice(
      db,
      getMailer(),
      workspace.id,
      invoiceId,
      workspace.name,
      publicUrl(`/p/invoice/${result.value.invoice.token}`),
    );
  } catch (error) {
    console.error("[email] invoice email failed", (error as Error).message);
    refresh();
    return {
      error:
        "The invoice is sent, but the email could not be delivered. Copy the link and send it yourself.",
    };
  }
  refresh();
  return null;
}

export async function voidInvoiceAction(invoiceId: string): Promise<FormState> {
  const { db, user, workspaceId } = await studio();
  const result = await voidInvoice(db, workspaceId, user.id, invoiceId);
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

export async function deleteInvoiceAction(invoiceId: string): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const detail = await getInvoice(db, workspaceId, invoiceId);
  if (!(await deleteDraftInvoice(db, workspaceId, invoiceId))) {
    return { error: "Only a draft invoice can be deleted." };
  }
  redirect(detail ? `/app/projects/${detail.project.id}` : "/app/invoices");
}
