import { and, desc, eq, inArray } from "drizzle-orm";
import {
  clients,
  contracts,
  projects,
  proposalLines,
  proposals,
  signatureEvents,
  users,
  workspaceMembers,
  workspaces,
  type Contract,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "@/lib/crm/activity";
import { isUuid } from "@/lib/crm/validation";
import { documentHash, isPublicToken, newPublicToken, sha256Hex } from "@/lib/esign/hash";
import { renderMergeFields, unknownMergeFields, type MergeContext } from "@/lib/esign/merge";
import { formatMoney, sumLines } from "@/lib/money";
import type { Storage } from "@/lib/storage";
import { getContractTemplate } from "./contract-templates";
import { DEFAULT_CONTRACT_BODY } from "./default-contract";
import { advanceStage, type ProposalResult } from "./proposals";
import type { ContractInput } from "./validation";

type Result<T> = ProposalResult<T>;

/** A signed PDF as built by the PDF module. Injected so this module stays testable and server-agnostic. */
export type BuildPdf = (input: {
  contractId: string;
  studioName: string;
  title: string;
  body: string;
  documentHash: string;
  signer: { name: string; email: string | null };
  signature: { method: "typed" | "drawn"; imagePng?: Uint8Array | null };
  audit: { signedAt: Date; ipAddress: string | null; userAgent: string | null };
}) => Promise<Uint8Array>;

const contractScope = (workspaceId: string, contractId: string) =>
  and(eq(contracts.workspaceId, workspaceId), eq(contracts.id, contractId));

/** A new draft contract, from the default text or one of the studio's templates. */
export async function createContract(
  db: AnyDb,
  workspaceId: string,
  projectId: string,
  templateId: string | null = null,
) {
  if (!isUuid(projectId)) return null;
  let body = DEFAULT_CONTRACT_BODY;
  if (templateId) {
    const template = await getContractTemplate(db, workspaceId, templateId);
    if (!template) return null;
    body = template.body;
  }
  const [project] = await db
    .select({ id: projects.id, title: projects.title })
    .from(projects)
    .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)));
  if (!project) return null;
  // Link the latest accepted proposal, so package and total merge fields fill in.
  const [accepted] = await db
    .select({ id: proposals.id })
    .from(proposals)
    .where(
      and(
        eq(proposals.workspaceId, workspaceId),
        eq(proposals.projectId, projectId),
        eq(proposals.status, "accepted"),
      ),
    )
    .orderBy(desc(proposals.respondedAt))
    .limit(1);
  const [row] = await db
    .insert(contracts)
    .values({
      workspaceId,
      projectId,
      proposalId: accepted?.id ?? null,
      title: `${project.title} agreement`,
      body,
      token: newPublicToken(),
    })
    .returning();
  return row!;
}

export function listContractsForProject(db: AnyDb, workspaceId: string, projectId: string) {
  if (!isUuid(projectId)) return Promise.resolve([]);
  return db
    .select()
    .from(contracts)
    .where(and(eq(contracts.workspaceId, workspaceId), eq(contracts.projectId, projectId)))
    .orderBy(desc(contracts.createdAt));
}

export async function getContract(db: AnyDb, workspaceId: string, contractId: string) {
  if (!isUuid(contractId)) return null;
  const [row] = await db
    .select({
      contract: contracts,
      project: { id: projects.id, title: projects.title, eventDate: projects.eventDate },
      client: { id: clients.id, name: clients.name, email: clients.email },
    })
    .from(contracts)
    .innerJoin(
      projects,
      and(eq(projects.workspaceId, contracts.workspaceId), eq(projects.id, contracts.projectId)),
    )
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(contractScope(workspaceId, contractId));
  return row ?? null;
}

export type ContractDetail = NonNullable<Awaited<ReturnType<typeof getContract>>>;

export async function updateContract(
  db: AnyDb,
  workspaceId: string,
  contractId: string,
  input: ContractInput,
): Promise<Result<Contract>> {
  if (!isUuid(contractId)) return { ok: false, error: "Contract not found." };
  const current = await getContract(db, workspaceId, contractId);
  if (!current) return { ok: false, error: "Contract not found." };
  if (current.contract.status !== "draft")
    return { ok: false, error: "Only drafts can be edited." };
  if (input.proposalId) {
    const [p] = await db
      .select({ id: proposals.id })
      .from(proposals)
      .where(
        and(
          eq(proposals.workspaceId, workspaceId),
          eq(proposals.id, input.proposalId),
          eq(proposals.projectId, current.project.id),
        ),
      );
    if (!p) return { ok: false, error: "Pick a proposal from this project." };
  }
  const [row] = await db
    .update(contracts)
    .set(input)
    .where(and(contractScope(workspaceId, contractId), eq(contracts.status, "draft")))
    .returning();
  return row ? { ok: true, value: row } : { ok: false, error: "Only drafts can be edited." };
}

export async function deleteDraftContract(db: AnyDb, workspaceId: string, contractId: string) {
  if (!isUuid(contractId)) return false;
  const rows = await db
    .delete(contracts)
    .where(and(contractScope(workspaceId, contractId), eq(contracts.status, "draft")))
    .returning({ id: contracts.id });
  return rows.length > 0;
}

/** Values for merge fields, from the client, project, linked proposal and studio. */
export async function mergeContext(
  db: AnyDb,
  workspaceId: string,
  detail: ContractDetail,
  today: string,
): Promise<MergeContext> {
  const [workspace] = await db
    .select({ name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  let packageNames: string | null = null;
  let total: string | null = null;
  if (detail.contract.proposalId) {
    const [proposal] = await db
      .select({ currency: proposals.currency })
      .from(proposals)
      .where(
        and(eq(proposals.workspaceId, workspaceId), eq(proposals.id, detail.contract.proposalId)),
      );
    const lines = await db
      .select()
      .from(proposalLines)
      .where(
        and(
          eq(proposalLines.workspaceId, workspaceId),
          eq(proposalLines.proposalId, detail.contract.proposalId),
        ),
      )
      .orderBy(proposalLines.position);
    if (proposal && lines.length > 0) {
      packageNames = lines.map((l) => l.description).join(", ");
      total = formatMoney(sumLines(lines), proposal.currency);
    }
  }
  return {
    "client.name": detail.client.name,
    "client.email": detail.client.email,
    "project.title": detail.project.title,
    "project.event_date": detail.project.eventDate ? longDate(detail.project.eventDate) : null,
    "package.name": packageNames,
    "proposal.total": total,
    "studio.name": workspace?.name ?? null,
    today: longDate(today),
  };
}

function longDate(value: string) {
  const [y, m, d] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

/** The title and body as the client would see them right now. */
export async function previewContract(
  db: AnyDb,
  workspaceId: string,
  detail: ContractDetail,
  today: string,
) {
  const context = await mergeContext(db, workspaceId, detail, today);
  return {
    title: renderMergeFields(detail.contract.title, context),
    body: renderMergeFields(detail.contract.body, context),
    unknown: [
      ...unknownMergeFields(detail.contract.title),
      ...unknownMergeFields(detail.contract.body),
    ],
  };
}

/**
 * Sends a draft. Freezes the rendered title and body and records their
 * SHA-256. After this the text the client signs never changes (a database
 * trigger enforces it). The caller emails the client afterwards.
 */
export async function sendContract(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  contractId: string,
  today: string,
): Promise<Result<ContractDetail>> {
  const detail = await getContract(db, workspaceId, contractId);
  if (!detail) return { ok: false, error: "Contract not found." };
  if (detail.contract.status !== "draft")
    return { ok: false, error: "This contract was already sent." };
  if (!detail.client.email)
    return { ok: false, error: `Add an email address for ${detail.client.name} first.` };
  const preview = await previewContract(db, workspaceId, detail, today);
  if (preview.unknown.length > 0) {
    return {
      ok: false,
      error: `Fix these merge fields before sending: ${preview.unknown.map((f) => `{{${f}}}`).join(", ")}.`,
    };
  }
  await db.transaction(async (tx) => {
    const rows = await tx
      .update(contracts)
      .set({
        status: "sent",
        sentAt: new Date(),
        renderedTitle: preview.title,
        renderedBody: preview.body,
        documentHash: documentHash(preview.title, preview.body),
        signerName: detail.client.name,
        signerEmail: detail.client.email,
      })
      .where(and(contractScope(workspaceId, contractId), eq(contracts.status, "draft")))
      .returning({ id: contracts.id });
    if (rows.length === 0) throw new Error("Contract changed while sending");
    await recordActivity(tx, workspaceId, {
      clientId: detail.client.id,
      projectId: detail.project.id,
      actorId,
      kind: "contract_sent",
      data: { contractId, title: preview.title },
    });
  });
  return { ok: true, value: (await getContract(db, workspaceId, contractId))! };
}

/** Withdraws a sent, unsigned contract. Signed contracts cannot be voided here. */
export async function voidContract(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  contractId: string,
): Promise<boolean> {
  const detail = await getContract(db, workspaceId, contractId);
  if (!detail || detail.contract.status !== "sent") return false;
  return db.transaction(async (tx) => {
    const rows = await tx
      .update(contracts)
      .set({ status: "void", voidedAt: new Date() })
      .where(and(contractScope(workspaceId, contractId), eq(contracts.status, "sent")))
      .returning({ id: contracts.id });
    if (rows.length === 0) return false;
    await recordActivity(tx, workspaceId, {
      clientId: detail.client.id,
      projectId: detail.project.id,
      actorId,
      kind: "contract_voided",
      data: { contractId, title: detail.contract.renderedTitle ?? detail.contract.title },
    });
    return true;
  });
}

export function listSignatureEvents(db: AnyDb, workspaceId: string, contractId: string) {
  if (!isUuid(contractId)) return Promise.resolve([]);
  return db
    .select()
    .from(signatureEvents)
    .where(
      and(eq(signatureEvents.workspaceId, workspaceId), eq(signatureEvents.contractId, contractId)),
    )
    .orderBy(signatureEvents.createdAt);
}

// ---------------------------------------------------------------------------
// Public signing by token.
// ---------------------------------------------------------------------------

export async function getContractByToken(db: AnyDb, token: string) {
  if (!isPublicToken(token)) return null;
  const [row] = await db
    .select({
      contract: contracts,
      client: { id: clients.id, name: clients.name },
      project: { id: projects.id, title: projects.title },
      workspace: { id: workspaces.id, name: workspaces.name, timezone: workspaces.timezone },
    })
    .from(contracts)
    .innerJoin(workspaces, eq(workspaces.id, contracts.workspaceId))
    .innerJoin(
      projects,
      and(eq(projects.workspaceId, contracts.workspaceId), eq(projects.id, contracts.projectId)),
    )
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(eq(contracts.token, token));
  // Drafts are never shown to clients.
  if (!row || row.contract.status === "draft") return null;
  return row;
}

export type PublicContract = NonNullable<Awaited<ReturnType<typeof getContractByToken>>>;

export type SignInput = {
  token: string;
  signerName: string;
  method: "typed" | "drawn";
  imagePng: Uint8Array | null;
  consent: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  now?: Date;
};

export type SignOutcome = {
  contract: Contract;
  pdf: Uint8Array;
  studioName: string;
  studioEmails: string[];
};

/**
 * Signs a sent contract. In one transaction: lock the contract, check the
 * frozen document still matches its hash, build and store the signed PDF,
 * append the signature event, mark the contract signed and move the project
 * to booked. Signing twice fails: only a contract in "sent" can be signed.
 */
export async function signContract(
  db: AnyDb,
  storage: Storage,
  buildPdf: BuildPdf,
  input: SignInput,
): Promise<Result<SignOutcome>> {
  if (!input.consent) return { ok: false, error: "Tick the box to agree to sign electronically." };
  const found = await getContractByToken(db, input.token);
  if (!found) return { ok: false, error: "This signing link is not valid." };
  const { workspace, client, project } = found;
  const signedAt = input.now ?? new Date();

  return db.transaction(async (tx) => {
    const [contract] = await tx
      .select()
      .from(contracts)
      .where(eq(contracts.id, found.contract.id))
      .for("update");
    if (!contract) return { ok: false, error: "This signing link is not valid." } as const;
    if (contract.status === "signed")
      return { ok: false, error: "This contract is already signed." } as const;
    if (contract.status !== "sent")
      return { ok: false, error: "This contract is no longer open for signing." } as const;
    if (!contract.renderedTitle || !contract.renderedBody || !contract.documentHash) {
      return { ok: false, error: "This contract is not ready to sign." } as const;
    }
    if (documentHash(contract.renderedTitle, contract.renderedBody) !== contract.documentHash) {
      return {
        ok: false,
        error: "This contract failed an integrity check. Ask the studio to resend it.",
      } as const;
    }

    const pdf = await buildPdf({
      contractId: contract.id,
      studioName: workspace.name,
      title: contract.renderedTitle,
      body: contract.renderedBody,
      documentHash: contract.documentHash,
      signer: { name: input.signerName, email: contract.signerEmail },
      signature: { method: input.method, imagePng: input.imagePng },
      audit: { signedAt, ipAddress: input.ipAddress, userAgent: input.userAgent },
    });
    const pdfSha256 = sha256Hex(pdf);
    const key = `${workspace.id}/contracts/${contract.id}/signed-${pdfSha256.slice(0, 16)}.pdf`;
    await storage.put(key, pdf, "application/pdf");

    await tx.insert(signatureEvents).values({
      workspaceId: workspace.id,
      contractId: contract.id,
      signerName: input.signerName,
      signerEmail: contract.signerEmail,
      method: input.method,
      signatureImage: input.imagePng ? Buffer.from(input.imagePng).toString("base64") : null,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      consent: true,
      documentHash: contract.documentHash,
      pdfSha256,
      signedAt,
    });
    const [signed] = await tx
      .update(contracts)
      .set({
        status: "signed",
        signedAt,
        signerName: input.signerName,
        signedPdfKey: key,
        signedPdfSha256: pdfSha256,
      })
      .where(and(eq(contracts.id, contract.id), eq(contracts.status, "sent")))
      .returning();
    if (!signed) throw new Error("Contract changed while signing");
    await recordActivity(tx, workspace.id, {
      clientId: client.id,
      projectId: project.id,
      kind: "contract_signed",
      data: {
        contractId: contract.id,
        title: contract.renderedTitle,
        signerName: input.signerName,
      },
    });
    await advanceStage(
      tx,
      workspace.id,
      client.id,
      project.id,
      null,
      ["inquiry", "proposal"],
      "booked",
    );

    const owners = await tx
      .select({ email: users.email })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          inArray(workspaceMembers.role, ["owner"]),
        ),
      );
    return {
      ok: true,
      value: {
        contract: signed,
        pdf,
        studioName: workspace.name,
        studioEmails: owners.map((o) => o.email),
      },
    } as const;
  });
}

/**
 * Reads the stored signed PDF and checks it against the hash recorded at
 * signing. `verified` is false if the stored file was altered afterwards.
 */
export async function readSignedPdf(storage: Storage, contract: Contract) {
  if (contract.status !== "signed" || !contract.signedPdfKey || !contract.signedPdfSha256)
    return null;
  const bytes = await storage.get(contract.signedPdfKey);
  if (!bytes) return null;
  return { bytes, verified: sha256Hex(bytes) === contract.signedPdfSha256 };
}
