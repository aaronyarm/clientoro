import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { activityEvents, clients, contracts, projects, signatureEvents } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { documentHash, sha256Hex } from "@/lib/esign/hash";
import { memoryStorage } from "@/lib/storage";
import { createTestDb } from "@/test/db";
import { createClientRow, createProjectRow, createWorkspace } from "@/test/factories";
import {
  createContract,
  getContract,
  getContractByToken,
  listSignatureEvents,
  readSignedPdf,
  sendContract,
  signContract,
  updateContract,
  voidContract,
} from "./contracts";
import { createPackage } from "./packages";
import {
  addCustomLine,
  addPackageLine,
  createProposal,
  deleteDraftProposal,
  getProposal,
  getProposalByToken,
  respondToProposal,
  sendProposal,
  updateProposal,
} from "./proposals";

vi.mock("server-only", () => ({}));
const { buildSignedContractPdf } = await import("@/lib/pdf/signed-contract");

let db: AnyDb;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

const TODAY = "2026-12-02";
const signer = (token: string, extra: Partial<Parameters<typeof signContract>[3]> = {}) => ({
  token,
  signerName: "Harriet Vale",
  method: "typed" as const,
  imagePng: null,
  consent: true,
  ipAddress: "203.0.113.7",
  userAgent: "Vitest",
  now: new Date("2026-12-02T10:00:00Z"),
  ...extra,
});

async function studioWithProject(currency = "GBP") {
  const { workspace, user } = await createWorkspace(db, { currency, name: "Northlight Studio" });
  const client = await createClientRow(db, workspace.id, {
    name: "Harriet Vale",
    email: "harriet@example.com",
  });
  const project = await createProjectRow(db, workspace.id, client.id, {
    title: "Vale wedding",
    eventDate: "2027-09-18",
  });
  return { workspace, user, client, project };
}

describe("proposals", () => {
  it("builds from packages and custom lines, sends, and moves the project to proposal", async () => {
    const { workspace, user, project } = await studioWithProject();
    const pkg = await createPackage(db, workspace.id, {
      name: "Full day",
      description: "8 hours",
      priceAmount: 250000,
    });
    const proposal = (await createProposal(db, workspace.id, project.id))!;
    expect(proposal.currency).toBe("GBP");
    expect((await addPackageLine(db, workspace.id, proposal.id, pkg.id)).ok).toBe(true);
    await addCustomLine(db, workspace.id, proposal.id, {
      description: "Second shooter",
      details: null,
      quantity: 2,
      unitAmount: 15000,
    });
    const detail = (await getProposal(db, workspace.id, proposal.id))!;
    expect(detail.total).toBe(280000);

    const sent = await sendProposal(db, workspace.id, user.id, proposal.id);
    expect(sent.ok).toBe(true);
    const [p] = await db.select().from(projects).where(eq(projects.id, project.id));
    expect(p!.stage).toBe("proposal");
    // Sent proposals are locked.
    expect(
      await updateProposal(db, workspace.id, proposal.id, {
        title: "x",
        message: null,
        expiresOn: null,
      }),
    ).toBeNull();
    expect(
      await addCustomLine(db, workspace.id, proposal.id, {
        description: "x",
        details: null,
        quantity: 1,
        unitAmount: 1,
      }),
    ).toBeNull();
  });

  it("refuses to send an empty proposal or one without a client email", async () => {
    const { workspace, user, project, client } = await studioWithProject();
    const proposal = (await createProposal(db, workspace.id, project.id))!;
    expect(await sendProposal(db, workspace.id, user.id, proposal.id)).toMatchObject({ ok: false });
    await addCustomLine(db, workspace.id, proposal.id, {
      description: "Shoot",
      details: null,
      quantity: 1,
      unitAmount: 100,
    });
    await db.update(clients).set({ email: null }).where(eq(clients.id, client.id));
    const result = await sendProposal(db, workspace.id, user.id, proposal.id);
    expect(result.ok).toBe(false);
  });

  it("lets the client accept once, and hides drafts from the public link", async () => {
    const { workspace, user, project } = await studioWithProject();
    const proposal = (await createProposal(db, workspace.id, project.id))!;
    expect(await getProposalByToken(db, proposal.token)).toBeNull();
    await addCustomLine(db, workspace.id, proposal.id, {
      description: "Shoot",
      details: null,
      quantity: 1,
      unitAmount: 100,
    });
    await sendProposal(db, workspace.id, user.id, proposal.id);
    expect((await respondToProposal(db, proposal.token, "accepted")).ok).toBe(true);
    expect((await respondToProposal(db, proposal.token, "declined")).ok).toBe(false);
    expect((await getProposalByToken(db, proposal.token))!.status).toBe("accepted");
  });

  it("only accepts accept or decline as a response, whatever the browser sends", async () => {
    const { workspace, user, project } = await studioWithProject();
    const proposal = (await createProposal(db, workspace.id, project.id))!;
    await addCustomLine(db, workspace.id, proposal.id, {
      description: "Shoot",
      details: null,
      quantity: 1,
      unitAmount: 100,
    });
    await sendProposal(db, workspace.id, user.id, proposal.id);
    for (const forged of ["draft", "sent", "expired"]) {
      expect((await respondToProposal(db, proposal.token, forged as "accepted")).ok).toBe(false);
    }
    expect((await getProposalByToken(db, proposal.token))!.status).toBe("sent");
  });

  it("won't delete a draft proposal that a contract links to", async () => {
    const { workspace, project } = await studioWithProject();
    const proposal = (await createProposal(db, workspace.id, project.id))!;
    const contract = (await createContract(db, workspace.id, project.id))!;
    await updateContract(db, workspace.id, contract.id, {
      title: "T",
      body: "B",
      proposalId: proposal.id,
    });
    expect((await deleteDraftProposal(db, workspace.id, proposal.id)).ok).toBe(false);
    await updateContract(db, workspace.id, contract.id, {
      title: "T",
      body: "B",
      proposalId: null,
    });
    expect((await deleteDraftProposal(db, workspace.id, proposal.id)).ok).toBe(true);
  });

  it("treats a proposal past its last day as expired", async () => {
    const { workspace, user, project } = await studioWithProject();
    const proposal = (await createProposal(db, workspace.id, project.id))!;
    await updateProposal(db, workspace.id, proposal.id, {
      title: "Old",
      message: null,
      expiresOn: "2020-01-01",
    });
    await addCustomLine(db, workspace.id, proposal.id, {
      description: "Shoot",
      details: null,
      quantity: 1,
      unitAmount: 100,
    });
    await sendProposal(db, workspace.id, user.id, proposal.id);
    expect((await getProposalByToken(db, proposal.token))!.status).toBe("expired");
    expect((await respondToProposal(db, proposal.token, "accepted")).ok).toBe(false);
  });

  it("does not let one studio use another studio's package or proposal", async () => {
    const a = await studioWithProject();
    const b = await studioWithProject();
    const pkgB = await createPackage(db, b.workspace.id, {
      name: "B",
      description: null,
      priceAmount: 1,
    });
    const proposalA = (await createProposal(db, a.workspace.id, a.project.id))!;
    expect((await addPackageLine(db, a.workspace.id, proposalA.id, pkgB.id)).ok).toBe(false);
    expect(await getProposal(db, b.workspace.id, proposalA.id)).toBeNull();
    expect(await createProposal(db, b.workspace.id, a.project.id)).toBeNull();
  });
});

async function acceptedProposalAndContract() {
  const ctx = await studioWithProject();
  const pkg = await createPackage(db, ctx.workspace.id, {
    name: "Full day",
    description: null,
    priceAmount: 250000,
  });
  const proposal = (await createProposal(db, ctx.workspace.id, ctx.project.id))!;
  await addPackageLine(db, ctx.workspace.id, proposal.id, pkg.id);
  await sendProposal(db, ctx.workspace.id, ctx.user.id, proposal.id);
  await respondToProposal(db, proposal.token, "accepted");
  const contract = (await createContract(db, ctx.workspace.id, ctx.project.id))!;
  return { ...ctx, proposal, contract };
}

describe("contracts and e-signatures", () => {
  it("fills merge fields from the accepted proposal and freezes the text at send", async () => {
    const { workspace, user, contract, client, proposal } = await acceptedProposalAndContract();
    expect(contract.proposalId).toBe(proposal.id);
    const sent = await sendContract(db, workspace.id, user.id, contract.id, TODAY);
    expect(sent.ok).toBe(true);
    const detail = (await getContract(db, workspace.id, contract.id))!;
    expect(detail.contract.renderedBody).toContain("Harriet Vale");
    expect(detail.contract.renderedBody).toContain("£2,500.00");
    expect(detail.contract.renderedBody).toContain("Full day");
    expect(detail.contract.renderedBody).toContain("Saturday, 18 September 2027");
    expect(detail.contract.documentHash).toBe(
      documentHash(detail.contract.renderedTitle!, detail.contract.renderedBody!),
    );
    // Editing the client afterwards does not change what the signer sees.
    await db.update(clients).set({ name: "Someone Else" }).where(eq(clients.id, client.id));
    const publicView = (await getContractByToken(db, contract.token))!;
    expect(publicView.contract.renderedBody).toContain("Harriet Vale");
    // Sent contracts cannot be edited.
    expect(
      (
        await updateContract(db, workspace.id, contract.id, {
          title: "x",
          body: "y",
          proposalId: null,
        })
      ).ok,
    ).toBe(false);
  });

  it("blocks sending with an unknown merge field", async () => {
    const { workspace, user, contract } = await acceptedProposalAndContract();
    await updateContract(db, workspace.id, contract.id, {
      title: "T",
      body: "Hi {{client.nmae}}",
      proposalId: null,
    });
    const result = await sendContract(db, workspace.id, user.id, contract.id, TODAY);
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.error).toContain("{{client.nmae}}");
  });

  it("signs once: audit row, stored PDF whose hash matches, project booked", async () => {
    const { workspace, user, contract, project } = await acceptedProposalAndContract();
    const storage = memoryStorage();
    await sendContract(db, workspace.id, user.id, contract.id, TODAY);
    const result = await signContract(db, storage, buildSignedContractPdf, signer(contract.token));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const [event] = await listSignatureEvents(db, workspace.id, contract.id);
    const detail = (await getContract(db, workspace.id, contract.id))!;
    expect(event).toMatchObject({
      signerName: "Harriet Vale",
      method: "typed",
      consent: true,
      ipAddress: "203.0.113.7",
      userAgent: "Vitest",
      documentHash: detail.contract.documentHash,
    });
    expect(detail.contract.status).toBe("signed");

    // The downloadable PDF matches the hash in the audit row.
    const pdf = (await readSignedPdf(storage, detail.contract))!;
    expect(pdf.verified).toBe(true);
    expect(sha256Hex(pdf.bytes)).toBe(event!.pdfSha256);
    expect(event!.pdfSha256).toBe(detail.contract.signedPdfSha256);

    const [p] = await db.select().from(projects).where(eq(projects.id, project.id));
    expect(p!.stage).toBe("booked");

    // Second attempt fails and writes nothing.
    const again = await signContract(db, storage, buildSignedContractPdf, signer(contract.token));
    expect(again).toMatchObject({ ok: false, error: "This contract is already signed." });
    expect(await listSignatureEvents(db, workspace.id, contract.id)).toHaveLength(1);
  });

  it("tampering with the stored PDF does not change the recorded hash", async () => {
    const { workspace, user, contract } = await acceptedProposalAndContract();
    const storage = memoryStorage();
    await sendContract(db, workspace.id, user.id, contract.id, TODAY);
    await signContract(db, storage, buildSignedContractPdf, signer(contract.token));
    const detail = (await getContract(db, workspace.id, contract.id))!;
    const recorded = detail.contract.signedPdfSha256;

    const stored = storage.objects.get(detail.contract.signedPdfKey!)!;
    const tampered = new Uint8Array(stored);
    tampered[200] ^= 0xff;
    await storage.put(detail.contract.signedPdfKey!, tampered, "application/pdf");

    const reread = (await getContract(db, workspace.id, contract.id))!;
    expect(reread.contract.signedPdfSha256).toBe(recorded);
    const [event] = await listSignatureEvents(db, workspace.id, contract.id);
    expect(event!.pdfSha256).toBe(recorded);
    expect((await readSignedPdf(storage, reread.contract))!.verified).toBe(false);
  });

  it("requires consent, refuses voided contracts, and accepts a drawn signature", async () => {
    const { workspace, user, contract } = await acceptedProposalAndContract();
    const storage = memoryStorage();
    await sendContract(db, workspace.id, user.id, contract.id, TODAY);
    expect(
      (
        await signContract(
          db,
          storage,
          buildSignedContractPdf,
          signer(contract.token, { consent: false }),
        )
      ).ok,
    ).toBe(false);

    // A 1x1 transparent PNG.
    const png = Uint8Array.from(
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
        "base64",
      ),
    );
    const drawn = await signContract(
      db,
      storage,
      buildSignedContractPdf,
      signer(contract.token, { method: "drawn", imagePng: png }),
    );
    expect(drawn.ok).toBe(true);

    const other = await acceptedProposalAndContract();
    await sendContract(db, other.workspace.id, other.user.id, other.contract.id, TODAY);
    expect(await voidContract(db, other.workspace.id, other.user.id, other.contract.id)).toBe(true);
    expect(
      (await signContract(db, storage, buildSignedContractPdf, signer(other.contract.token))).ok,
    ).toBe(false);
  });

  it("refuses to sign if the frozen text was altered in the database", async () => {
    const { workspace, user, contract } = await acceptedProposalAndContract();
    await sendContract(db, workspace.id, user.id, contract.id, TODAY);
    // Simulate tampering by bypassing the trigger for this one statement.
    await db.execute(sql`alter table contracts disable trigger contracts_protect_legal_record`);
    await db
      .update(contracts)
      .set({ renderedBody: "Different terms" })
      .where(eq(contracts.id, contract.id));
    await db.execute(sql`alter table contracts enable trigger contracts_protect_legal_record`);
    const result = await signContract(
      db,
      memoryStorage(),
      buildSignedContractPdf,
      signer(contract.token),
    );
    expect(result).toMatchObject({ ok: false });
    expect(!result.ok && result.error).toContain("integrity");
  });

  it("protects legal records in the database", async () => {
    const { workspace, user, contract } = await acceptedProposalAndContract();
    await sendContract(db, workspace.id, user.id, contract.id, TODAY);
    await expect(
      db.update(contracts).set({ renderedBody: "changed" }).where(eq(contracts.id, contract.id)),
    ).rejects.toThrow();
    await signContract(db, memoryStorage(), buildSignedContractPdf, signer(contract.token));
    await expect(db.update(signatureEvents).set({ signerName: "x" })).rejects.toThrow();
    await expect(
      db.delete(signatureEvents).where(eq(signatureEvents.contractId, contract.id)),
    ).rejects.toThrow();
    await expect(db.delete(contracts).where(eq(contracts.id, contract.id))).rejects.toThrow();
    await expect(
      db.update(contracts).set({ status: "void" }).where(eq(contracts.id, contract.id)),
    ).rejects.toThrow();
    // The project cannot be deleted while it holds a contract.
    await expect(db.delete(projects).where(eq(projects.id, contract.projectId))).rejects.toThrow();
  });

  it("keeps contracts inside their workspace", async () => {
    const a = await acceptedProposalAndContract();
    const b = await studioWithProject();
    expect(await getContract(db, b.workspace.id, a.contract.id)).toBeNull();
    expect((await sendContract(db, b.workspace.id, b.user.id, a.contract.id, TODAY)).ok).toBe(
      false,
    );
    expect(await createContract(db, b.workspace.id, a.project.id)).toBeNull();
    // Draft contracts are not reachable by token.
    expect(await getContractByToken(db, a.contract.token)).toBeNull();
  });

  it("logs proposal and contract events on the timeline", async () => {
    const { workspace, user, contract, project } = await acceptedProposalAndContract();
    await sendContract(db, workspace.id, user.id, contract.id, TODAY);
    await signContract(db, memoryStorage(), buildSignedContractPdf, signer(contract.token));
    const kinds = (
      await db
        .select({ kind: activityEvents.kind })
        .from(activityEvents)
        .where(eq(activityEvents.projectId, project.id))
    ).map((r) => r.kind);
    expect(kinds).toEqual(
      expect.arrayContaining([
        "proposal_sent",
        "proposal_accepted",
        "contract_sent",
        "contract_signed",
        "stage_changed",
      ]),
    );
  });
});
