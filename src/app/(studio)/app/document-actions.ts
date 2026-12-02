"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { contractSentEmail, proposalSentEmail } from "@/emails/documents";
import type { FormState } from "@/lib/crm/form-state";
import { fieldErrors } from "@/lib/crm/validation";
import {
  createContract,
  deleteDraftContract,
  getContract,
  sendContract,
  updateContract,
  voidContract,
} from "@/lib/docs/contracts";
import {
  createPackage,
  deletePackage,
  updatePackage,
  workspaceCurrency,
} from "@/lib/docs/packages";
import {
  addCustomLine,
  addPackageLine,
  createProposal,
  deleteDraftProposal,
  getProposal,
  removeLine,
  sendProposal,
  updateProposal,
} from "@/lib/docs/proposals";
import {
  contractInputSchema,
  lineInputSchema,
  packageInputSchema,
  proposalInputSchema,
} from "@/lib/docs/validation";
import { getMailer } from "@/lib/email/server";
import { todayIn } from "@/lib/format";
import { formatMoney, parseMoney } from "@/lib/money";
import { publicUrl } from "@/lib/public-url";
import { requireWritableStudio } from "@/lib/session";

// Every action resolves the workspace from the session. Ids from the page are
// only ever looked up inside that workspace.

async function studio() {
  const { user, workspace } = await requireWritableStudio();
  return { db: getDb(), userId: user.id, workspace, workspaceId: workspace.id };
}

function entries(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData) if (typeof value === "string") out[key] = value;
  return out;
}

const NOT_FOUND: FormState = { error: "That record no longer exists in this studio." };

function priceField(raw: string | undefined, currency: string, field = "price") {
  const amount = parseMoney(raw ?? "", currency);
  return amount === null
    ? { error: { fieldErrors: { [field]: `Enter an amount like 1250 or 1250.00.` } } as FormState }
    : { amount };
}

// --- Packages ------------------------------------------------------------

export async function createPackageAction(_: FormState, formData: FormData): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const data = entries(formData);
  const price = priceField(data.price, await workspaceCurrency(db, workspaceId));
  const parsed = packageInputSchema.safeParse({ ...data, priceAmount: price.amount ?? 0 });
  if (!parsed.success || price.error) {
    return {
      fieldErrors: {
        ...(parsed.success ? {} : fieldErrors(parsed.error)),
        ...(price.error?.fieldErrors ?? {}),
      },
    };
  }
  await createPackage(db, workspaceId, parsed.data);
  refresh();
  return null;
}

export async function updatePackageAction(
  packageId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const data = entries(formData);
  const price = priceField(data.price, await workspaceCurrency(db, workspaceId));
  const parsed = packageInputSchema.safeParse({ ...data, priceAmount: price.amount ?? 0 });
  if (!parsed.success || price.error) {
    return {
      fieldErrors: {
        ...(parsed.success ? {} : fieldErrors(parsed.error)),
        ...(price.error?.fieldErrors ?? {}),
      },
    };
  }
  if (!(await updatePackage(db, workspaceId, packageId, parsed.data))) return NOT_FOUND;
  redirect("/app/packages");
}

export async function deletePackageAction(packageId: string) {
  const { db, workspaceId } = await studio();
  await deletePackage(db, workspaceId, packageId);
  redirect("/app/packages");
}

// --- Proposals -----------------------------------------------------------

export async function createProposalAction(projectId: string) {
  const { db, workspaceId } = await studio();
  const proposal = await createProposal(db, workspaceId, projectId);
  if (!proposal) redirect("/app/projects");
  redirect(`/app/proposals/${proposal.id}`);
}

export async function updateProposalAction(
  proposalId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const parsed = proposalInputSchema.safeParse(entries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  if (!(await updateProposal(db, workspaceId, proposalId, parsed.data))) return NOT_FOUND;
  refresh();
  return null;
}

export async function addPackageLineAction(
  proposalId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const result = await addPackageLine(
    db,
    workspaceId,
    proposalId,
    String(formData.get("packageId") ?? ""),
  );
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

export async function addCustomLineAction(
  proposalId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const proposal = await getProposal(db, workspaceId, proposalId);
  if (!proposal) return NOT_FOUND;
  const data = entries(formData);
  const price = priceField(data.price, proposal.proposal.currency);
  const parsed = lineInputSchema.safeParse({ ...data, unitAmount: price.amount ?? 0 });
  if (!parsed.success || price.error) {
    return {
      fieldErrors: {
        ...(parsed.success ? {} : fieldErrors(parsed.error)),
        ...(price.error?.fieldErrors ?? {}),
      },
    };
  }
  if (!(await addCustomLine(db, workspaceId, proposalId, parsed.data))) return NOT_FOUND;
  refresh();
  return null;
}

export async function removeLineAction(proposalId: string, lineId: string) {
  const { db, workspaceId } = await studio();
  await removeLine(db, workspaceId, proposalId, lineId);
  refresh();
}

export async function sendProposalAction(proposalId: string): Promise<FormState> {
  const { db, userId, workspace } = await studio();
  const result = await sendProposal(db, workspace.id, userId, proposalId);
  if (!result.ok) return { error: result.error };
  const { proposal, client, total } = result.value;
  try {
    const email = await proposalSentEmail({
      studioName: workspace.name,
      clientName: client.name,
      title: proposal.title,
      total: formatMoney(total, proposal.currency),
      url: publicUrl(`/p/proposal/${proposal.token}`),
    });
    await getMailer().send({ to: client.email!, ...email });
  } catch (error) {
    console.error("[email] proposal email failed", (error as Error).message);
    refresh();
    return {
      error:
        "The proposal is sent, but the email could not be delivered. Copy the link and send it yourself.",
    };
  }
  refresh();
  return null;
}

export async function deleteProposalAction(proposalId: string): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const detail = await getProposal(db, workspaceId, proposalId);
  const result = await deleteDraftProposal(db, workspaceId, proposalId);
  if (!result.ok) return { error: result.error };
  redirect(detail ? `/app/projects/${detail.project.id}` : "/app/projects");
}

// --- Contracts -----------------------------------------------------------

export async function createContractAction(projectId: string, formData?: FormData) {
  const { db, workspaceId } = await studio();
  const picked = formData?.get("templateId");
  const templateId = typeof picked === "string" && picked ? picked : null;
  const contract = await createContract(db, workspaceId, projectId, templateId);
  if (!contract) redirect("/app/projects");
  redirect(`/app/contracts/${contract.id}`);
}

export async function updateContractAction(
  contractId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, workspaceId } = await studio();
  const parsed = contractInputSchema.safeParse(entries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const result = await updateContract(db, workspaceId, contractId, parsed.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return null;
}

export async function sendContractAction(contractId: string): Promise<FormState> {
  const { db, userId, workspace } = await studio();
  const result = await sendContract(
    db,
    workspace.id,
    userId,
    contractId,
    todayIn(workspace.timezone),
  );
  if (!result.ok) return { error: result.error };
  const { contract, client } = result.value;
  try {
    const email = await contractSentEmail({
      studioName: workspace.name,
      clientName: client.name,
      title: contract.renderedTitle ?? contract.title,
      url: publicUrl(`/p/contract/${contract.token}`),
    });
    await getMailer().send({ to: client.email!, ...email });
  } catch (error) {
    console.error("[email] contract email failed", (error as Error).message);
    refresh();
    return {
      error:
        "The contract is sent, but the email could not be delivered. Copy the link and send it yourself.",
    };
  }
  refresh();
  return null;
}

export async function voidContractAction(contractId: string): Promise<FormState> {
  const { db, userId, workspaceId } = await studio();
  if (!(await voidContract(db, workspaceId, userId, contractId))) {
    return { error: "Only a sent, unsigned contract can be voided." };
  }
  refresh();
  return null;
}

export async function deleteContractAction(contractId: string) {
  const { db, workspaceId } = await studio();
  const detail = await getContract(db, workspaceId, contractId);
  await deleteDraftContract(db, workspaceId, contractId);
  redirect(detail ? `/app/projects/${detail.project.id}` : "/app/projects");
}
