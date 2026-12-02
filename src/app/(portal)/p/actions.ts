"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { startCheckout } from "@/lib/billing/invoices";
import { billingConfig } from "@/lib/billing/server";
import { publicUrl } from "@/lib/public-url";
import { contractSignedEmail } from "@/emails/documents";
import type { FormState } from "@/lib/crm/form-state";
import { fieldErrors } from "@/lib/crm/validation";
import { signContract } from "@/lib/docs/contracts";
import { respondToProposal } from "@/lib/docs/proposals";
import { signInputSchema } from "@/lib/docs/validation";
import { getMailer } from "@/lib/email/server";
import { buildSignedContractPdf, isPng } from "@/lib/pdf/signed-contract";
import { requestMeta } from "@/lib/request-meta";
import { getStorage } from "@/lib/storage/server";

// Public actions. The token is the only identifier: it is bound on the server
// page, and everything else (workspace, contract, client) is derived from it.

export async function respondToProposalAction(
  token: string,
  response: "accepted" | "declined",
): Promise<FormState> {
  const result = await respondToProposal(getDb(), token, response);
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

const MAX_SIGNATURE_BYTES = 200_000;

function decodeSignature(dataUrl: string | undefined): Uint8Array | null {
  if (!dataUrl?.startsWith("data:image/png;base64,")) return null;
  const bytes = Uint8Array.from(
    Buffer.from(dataUrl.slice("data:image/png;base64,".length), "base64"),
  );
  return bytes.length <= MAX_SIGNATURE_BYTES && isPng(bytes) ? bytes : null;
}

export async function signContractAction(
  token: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = signInputSchema.safeParse({
    signerName: formData.get("signerName") ?? "",
    method: formData.get("method") ?? "typed",
    signatureImage: formData.get("signatureImage") || undefined,
    consent: formData.get("consent") === "on",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const imagePng =
    parsed.data.method === "drawn" ? decodeSignature(parsed.data.signatureImage) : null;
  if (parsed.data.method === "drawn" && !imagePng) {
    return {
      fieldErrors: { signatureImage: "That drawing could not be read. Clear it and try again." },
    };
  }

  const meta = await requestMeta();
  const result = await signContract(getDb(), getStorage(), buildSignedContractPdf, {
    token,
    signerName: parsed.data.signerName,
    method: parsed.data.method,
    imagePng,
    consent: parsed.data.consent,
    ...meta,
  });
  if (!result.ok) return { error: result.error };

  // The signature is recorded. Emails are best effort and never undo it.
  const { contract, pdf, studioName, studioEmails } = result.value;
  const title = contract.renderedTitle ?? contract.title;
  const attachment = {
    filename: "signed-contract.pdf",
    content: pdf,
    contentType: "application/pdf",
  };
  const mailer = getMailer();
  const sends: Promise<void>[] = [];
  if (contract.signerEmail) {
    sends.push(
      contractSignedEmail({
        studioName,
        signerName: parsed.data.signerName,
        title,
        documentHash: contract.documentHash ?? "",
        forStudio: false,
      }).then((email) =>
        mailer.send({ to: contract.signerEmail!, ...email, attachments: [attachment] }),
      ),
    );
  }
  if (studioEmails.length > 0) {
    sends.push(
      contractSignedEmail({
        studioName,
        signerName: parsed.data.signerName,
        title,
        documentHash: contract.documentHash ?? "",
        forStudio: true,
      }).then((email) => mailer.send({ to: studioEmails, ...email, attachments: [attachment] })),
    );
  }
  for (const outcome of await Promise.allSettled(sends)) {
    if (outcome.status === "rejected")
      console.error("[email] signed-contract email failed", String(outcome.reason));
  }
  refresh();
  return null;
}

/**
 * Opens Stripe Checkout for one payment on an invoice. The token is bound on
 * the server page; the schedule item id is checked against that invoice.
 */
export async function payInvoiceAction(token: string, itemId: string): Promise<FormState> {
  const config = billingConfig();
  if (!config.ready) {
    return { error: "Online payment isn't available for this invoice. Please contact the studio." };
  }
  const base = publicUrl(`/p/invoice/${token}`);
  let result: Awaited<ReturnType<typeof startCheckout>>;
  try {
    result = await startCheckout(getDb(), config.factory, config.key, {
      token,
      itemId,
      successUrl: `${base}?paid=1`,
      cancelUrl: base,
    });
  } catch (error) {
    console.error("[stripe] checkout failed:", (error as Error).message);
    return { error: "The payment page didn't open. Please try again in a minute." };
  }
  if (!result.ok) return { error: result.error };
  redirect(result.value.url);
}
