import { and, asc, desc, eq, max, sql } from "drizzle-orm";
import {
  clients,
  contracts,
  packages,
  projects,
  proposalLines,
  proposals,
  workspaces,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "@/lib/crm/activity";
import { isUuid } from "@/lib/crm/validation";
import { newPublicToken, isPublicToken } from "@/lib/esign/hash";
import { todayIn } from "@/lib/format";
import { sumLines } from "@/lib/money";
import { workspaceCurrency } from "./packages";
import type { LineInput, ProposalInput } from "./validation";

export type ProposalResult<T> = { ok: true; value: T } | { ok: false; error: string };

async function projectInWorkspace(db: AnyDb, workspaceId: string, projectId: string) {
  if (!isUuid(projectId)) return null;
  const [row] = await db
    .select({
      id: projects.id,
      title: projects.title,
      stage: projects.stage,
      clientId: projects.clientId,
    })
    .from(projects)
    .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)));
  return row ?? null;
}

export async function createProposal(db: AnyDb, workspaceId: string, projectId: string) {
  const project = await projectInWorkspace(db, workspaceId, projectId);
  if (!project) return null;
  const currency = await workspaceCurrency(db, workspaceId);
  const [row] = await db
    .insert(proposals)
    .values({
      workspaceId,
      projectId,
      title: `Proposal for ${project.title}`,
      currency,
      token: newPublicToken(),
    })
    .returning();
  return row!;
}

export async function listProposalsForProject(db: AnyDb, workspaceId: string, projectId: string) {
  if (!isUuid(projectId)) return [];
  const rows = await db
    .select({
      proposal: proposals,
      total: sql<number>`coalesce(sum(${proposalLines.quantity} * ${proposalLines.unitAmount}), 0)::int`,
    })
    .from(proposals)
    .leftJoin(
      proposalLines,
      and(
        eq(proposalLines.workspaceId, proposals.workspaceId),
        eq(proposalLines.proposalId, proposals.id),
      ),
    )
    .where(and(eq(proposals.workspaceId, workspaceId), eq(proposals.projectId, projectId)))
    .groupBy(proposals.id)
    .orderBy(desc(proposals.createdAt));
  return rows.map((r) => ({ ...r.proposal, total: Number(r.total) }));
}

async function loadLines(db: AnyDb, workspaceId: string, proposalId: string) {
  return db
    .select()
    .from(proposalLines)
    .where(
      and(eq(proposalLines.workspaceId, workspaceId), eq(proposalLines.proposalId, proposalId)),
    )
    .orderBy(asc(proposalLines.position), asc(proposalLines.createdAt));
}

/** A proposal with its lines, project and client. Null when not in this workspace. */
export async function getProposal(db: AnyDb, workspaceId: string, proposalId: string) {
  if (!isUuid(proposalId)) return null;
  const [row] = await db
    .select({
      proposal: proposals,
      project: { id: projects.id, title: projects.title, eventDate: projects.eventDate },
      client: { id: clients.id, name: clients.name, email: clients.email },
    })
    .from(proposals)
    .innerJoin(
      projects,
      and(eq(projects.workspaceId, proposals.workspaceId), eq(projects.id, proposals.projectId)),
    )
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(and(eq(proposals.workspaceId, workspaceId), eq(proposals.id, proposalId)));
  if (!row) return null;
  const lines = await loadLines(db, workspaceId, proposalId);
  return { ...row, lines, total: sumLines(lines) };
}

export type ProposalDetail = NonNullable<Awaited<ReturnType<typeof getProposal>>>;

/** Only drafts can be edited. Returns the draft, or null when missing or already sent. */
async function draftFor(db: AnyDb, workspaceId: string, proposalId: string) {
  if (!isUuid(proposalId)) return null;
  const [row] = await db
    .select()
    .from(proposals)
    .where(and(eq(proposals.workspaceId, workspaceId), eq(proposals.id, proposalId)));
  return row && row.status === "draft" ? row : null;
}

export async function updateProposal(
  db: AnyDb,
  workspaceId: string,
  proposalId: string,
  input: ProposalInput,
) {
  if (!(await draftFor(db, workspaceId, proposalId))) return null;
  const [row] = await db
    .update(proposals)
    .set(input)
    .where(
      and(
        eq(proposals.workspaceId, workspaceId),
        eq(proposals.id, proposalId),
        eq(proposals.status, "draft"),
      ),
    )
    .returning();
  return row ?? null;
}

async function nextPosition(db: AnyDb, workspaceId: string, proposalId: string) {
  const [row] = await db
    .select({ max: max(proposalLines.position) })
    .from(proposalLines)
    .where(
      and(eq(proposalLines.workspaceId, workspaceId), eq(proposalLines.proposalId, proposalId)),
    );
  return (row?.max ?? -1) + 1;
}

export async function addCustomLine(
  db: AnyDb,
  workspaceId: string,
  proposalId: string,
  input: LineInput,
) {
  if (!(await draftFor(db, workspaceId, proposalId))) return null;
  const [line] = await db
    .insert(proposalLines)
    .values({
      workspaceId,
      proposalId,
      position: await nextPosition(db, workspaceId, proposalId),
      ...input,
    })
    .returning();
  return line!;
}

/** Copies a package into the proposal as a line. The package must be in this workspace and currency. */
export async function addPackageLine(
  db: AnyDb,
  workspaceId: string,
  proposalId: string,
  packageId: string,
): Promise<ProposalResult<typeof proposalLines.$inferSelect>> {
  const draft = await draftFor(db, workspaceId, proposalId);
  if (!draft || !isUuid(packageId)) return { ok: false, error: "Proposal not found." };
  const [pkg] = await db
    .select()
    .from(packages)
    .where(and(eq(packages.workspaceId, workspaceId), eq(packages.id, packageId)));
  if (!pkg) return { ok: false, error: "Package not found." };
  if (pkg.currency !== draft.currency) {
    return {
      ok: false,
      error: `This package is priced in ${pkg.currency}, the proposal in ${draft.currency}.`,
    };
  }
  const [line] = await db
    .insert(proposalLines)
    .values({
      workspaceId,
      proposalId,
      packageId: pkg.id,
      position: await nextPosition(db, workspaceId, proposalId),
      description: pkg.name,
      details: pkg.description,
      quantity: 1,
      unitAmount: pkg.priceAmount,
    })
    .returning();
  return { ok: true, value: line! };
}

export async function removeLine(
  db: AnyDb,
  workspaceId: string,
  proposalId: string,
  lineId: string,
) {
  if (!isUuid(lineId) || !(await draftFor(db, workspaceId, proposalId))) return false;
  const rows = await db
    .delete(proposalLines)
    .where(
      and(
        eq(proposalLines.workspaceId, workspaceId),
        eq(proposalLines.proposalId, proposalId),
        eq(proposalLines.id, lineId),
      ),
    )
    .returning({ id: proposalLines.id });
  return rows.length > 0;
}

/** Drafts that were never sent can be deleted, unless a contract uses them for its merge fields. */
export async function deleteDraftProposal(
  db: AnyDb,
  workspaceId: string,
  proposalId: string,
): Promise<ProposalResult<null>> {
  if (!isUuid(proposalId)) return { ok: false, error: "Proposal not found." };
  const [linked] = await db
    .select({ id: contracts.id })
    .from(contracts)
    .where(and(eq(contracts.workspaceId, workspaceId), eq(contracts.proposalId, proposalId)))
    .limit(1);
  if (linked)
    return {
      ok: false,
      error: "A contract uses this proposal for its package and total. Unlink it first.",
    };
  const rows = await db
    .delete(proposals)
    .where(
      and(
        eq(proposals.workspaceId, workspaceId),
        eq(proposals.id, proposalId),
        eq(proposals.status, "draft"),
      ),
    )
    .returning({ id: proposals.id });
  return rows.length > 0
    ? { ok: true, value: null }
    : { ok: false, error: "Only drafts can be deleted." };
}

/**
 * Sends a draft: marks it sent and moves an inquiry project to the proposal
 * stage, in one transaction. The caller emails the client afterwards.
 */
export async function sendProposal(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  proposalId: string,
): Promise<ProposalResult<ProposalDetail>> {
  const detail = await getProposal(db, workspaceId, proposalId);
  if (!detail) return { ok: false, error: "Proposal not found." };
  if (detail.proposal.status !== "draft")
    return { ok: false, error: "This proposal was already sent." };
  if (detail.lines.length === 0)
    return { ok: false, error: "Add at least one line before sending." };
  if (!detail.client.email)
    return { ok: false, error: `Add an email address for ${detail.client.name} first.` };

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(proposals)
      .set({ status: "sent", sentAt: new Date() })
      .where(
        and(
          eq(proposals.workspaceId, workspaceId),
          eq(proposals.id, proposalId),
          eq(proposals.status, "draft"),
        ),
      )
      .returning({ id: proposals.id });
    if (updated.length === 0) throw new Error("Proposal changed while sending");
    await recordActivity(tx, workspaceId, {
      clientId: detail.client.id,
      projectId: detail.project.id,
      actorId,
      kind: "proposal_sent",
      data: {
        proposalId,
        title: detail.proposal.title,
        total: detail.total,
        currency: detail.proposal.currency,
      },
    });
    await advanceStage(
      tx as unknown as AnyDb,
      workspaceId,
      detail.client.id,
      detail.project.id,
      actorId,
      ["inquiry"],
      "proposal",
    );
  });
  return { ok: true, value: (await getProposal(db, workspaceId, proposalId))! };
}

/** Moves a project forward only if it is still in one of the given stages. */
export async function advanceStage(
  db: AnyDb,
  workspaceId: string,
  clientId: string,
  projectId: string,
  actorId: string | null,
  from: (typeof projects.$inferSelect.stage)[],
  to: typeof projects.$inferSelect.stage,
) {
  const [current] = await db
    .select({ stage: projects.stage })
    .from(projects)
    .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)))
    .for("update");
  if (!current || !from.includes(current.stage)) return;
  await db
    .update(projects)
    .set({ stage: to })
    .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)));
  await recordActivity(db, workspaceId, {
    clientId,
    projectId,
    actorId,
    kind: "stage_changed",
    data: { from: current.stage, to },
  });
}

// ---------------------------------------------------------------------------
// Public (client-facing) access by token. The token alone identifies the
// proposal and its workspace; no ids from the browser are trusted.
// ---------------------------------------------------------------------------

export async function getProposalByToken(db: AnyDb, token: string) {
  if (!isPublicToken(token)) return null;
  const [row] = await db
    .select({
      proposal: proposals,
      project: { id: projects.id, title: projects.title, eventDate: projects.eventDate },
      client: { id: clients.id, name: clients.name },
      workspace: { name: workspaces.name, timezone: workspaces.timezone },
    })
    .from(proposals)
    .innerJoin(workspaces, eq(workspaces.id, proposals.workspaceId))
    .innerJoin(
      projects,
      and(eq(projects.workspaceId, proposals.workspaceId), eq(projects.id, proposals.projectId)),
    )
    .innerJoin(
      clients,
      and(eq(clients.workspaceId, projects.workspaceId), eq(clients.id, projects.clientId)),
    )
    .where(eq(proposals.token, token));
  // Drafts are not visible to clients.
  if (!row || row.proposal.status === "draft") return null;
  const lines = await loadLines(db, row.proposal.workspaceId, row.proposal.id);
  const expired =
    row.proposal.status === "sent" &&
    row.proposal.expiresOn !== null &&
    row.proposal.expiresOn < todayIn(row.workspace.timezone);
  return {
    ...row,
    lines,
    total: sumLines(lines),
    status: expired ? ("expired" as const) : row.proposal.status,
  };
}

export type PublicProposal = NonNullable<Awaited<ReturnType<typeof getProposalByToken>>>;

/** The client accepts or declines. Single use: only a sent, unexpired proposal changes. */
export async function respondToProposal(
  db: AnyDb,
  token: string,
  response: "accepted" | "declined",
): Promise<ProposalResult<PublicProposal>> {
  // Bound action arguments come back from the browser: check the value, not just its type.
  if (response !== "accepted" && response !== "declined")
    return { ok: false, error: "Choose accept or decline." };
  const current = await getProposalByToken(db, token);
  if (!current) return { ok: false, error: "This proposal link is not valid." };
  if (current.status === "expired") {
    await db
      .update(proposals)
      .set({ status: "expired" })
      .where(and(eq(proposals.id, current.proposal.id), eq(proposals.status, "sent")));
    return { ok: false, error: "This proposal has expired. Ask the studio for a new one." };
  }
  if (current.status !== "sent")
    return { ok: false, error: "This proposal already has a response." };
  const { workspaceId, id } = current.proposal;
  const changed = await db.transaction(async (tx) => {
    const rows = await tx
      .update(proposals)
      .set({ status: response, respondedAt: new Date() })
      .where(and(eq(proposals.id, id), eq(proposals.status, "sent")))
      .returning({ id: proposals.id });
    if (rows.length === 0) return false;
    await recordActivity(tx, workspaceId, {
      clientId: current.client.id,
      projectId: current.project.id,
      kind: response === "accepted" ? "proposal_accepted" : "proposal_declined",
      data: { proposalId: id, title: current.proposal.title },
    });
    return true;
  });
  if (!changed) return { ok: false, error: "This proposal already has a response." };
  return { ok: true, value: (await getProposalByToken(db, token))! };
}
