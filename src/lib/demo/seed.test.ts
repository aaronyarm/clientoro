import { count, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  bookingLinks,
  clients,
  contracts,
  contractTemplates,
  forms,
  invoices,
  packages,
  payments,
  projects,
  proposals,
  formRequests,
  signatureEvents,
  users,
  workflowRuns,
  workspaces,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { listInvoicesForProject } from "@/lib/billing/invoices";
import { memoryStorage } from "@/lib/storage";
import { isSignupOpen } from "@/lib/workspaces";
import { createTestDb } from "@/test/db";
import { DEMO_EMAIL, seedDemo } from "./seed";

vi.mock("server-only", () => ({}));
const { buildSignedContractPdf } = await import("@/lib/pdf/signed-contract");

let db: AnyDb;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

const PASSWORD = "local-demo-password-for-tests";
const NOW = new Date("2026-12-02T10:00:00Z");

describe("demo seed", () => {
  it("refuses cloud mode and a missing or weak password", async () => {
    const storage = memoryStorage();
    const base = { storage, buildPdf: buildSignedContractPdf, now: NOW };
    expect(await seedDemo(db, { ...base, password: PASSWORD, deployment: "cloud" })).toMatchObject({
      status: "refused",
    });
    expect(
      await seedDemo(db, { ...base, password: undefined, deployment: "self_host" }),
    ).toMatchObject({ status: "refused", reason: expect.stringContaining("DEMO_PASSWORD") });
    expect(
      await seedDemo(db, { ...base, password: "change-me-please", deployment: "self_host" }),
    ).toMatchObject({ status: "refused" });
    const [u] = await db.select({ n: count() }).from(users);
    expect(u!.n).toBe(0);
  });

  it("keeps nothing when a step fails, so a rerun can still succeed", async () => {
    const broken = memoryStorage();
    broken.put = async () => {
      throw new Error("storage is down");
    };
    await expect(
      seedDemo(db, {
        storage: broken,
        buildPdf: buildSignedContractPdf,
        password: PASSWORD,
        deployment: "self_host",
        now: NOW,
      }),
    ).rejects.toThrow();
    expect(await db.$count(users)).toBe(0);
    expect(await db.$count(workspaces)).toBe(0);
  });

  it("creates the studio described in the spec, once, and sends nothing", async () => {
    const storage = memoryStorage();
    const result = await seedDemo(db, {
      storage,
      buildPdf: buildSignedContractPdf,
      password: PASSWORD,
      deployment: "self_host",
      now: NOW,
    });
    expect(result.status).toBe("created");
    if (result.status !== "created") return;
    const ws = result.workspaceId;

    const [studio] = await db.select().from(workspaces).where(eq(workspaces.id, ws));
    expect(studio).toMatchObject({
      name: "Northlight Studio",
      currency: "GBP",
      country: "GB",
      taxLabel: "VAT",
    });
    expect(await db.$count(clients, eq(clients.workspaceId, ws))).toBe(8);
    expect(await db.$count(projects, eq(projects.workspaceId, ws))).toBe(6);
    expect(await db.$count(packages, eq(packages.workspaceId, ws))).toBe(2);
    expect(await db.$count(contractTemplates, eq(contractTemplates.workspaceId, ws))).toBe(2);
    expect(await db.$count(bookingLinks, eq(bookingLinks.workspaceId, ws))).toBe(1);
    expect(await db.$count(formRequests, eq(formRequests.workspaceId, ws))).toBe(1);

    const stages = (await db.select().from(projects).where(eq(projects.workspaceId, ws))).map(
      (p) => p.stage,
    );
    expect(new Set(stages)).toEqual(new Set(["inquiry", "proposal", "booked", "delivered"]));

    const allProposals = await db.select().from(proposals).where(eq(proposals.workspaceId, ws));
    expect(allProposals.filter((p) => p.status === "accepted")).toHaveLength(1);

    const [contract] = await db.select().from(contracts).where(eq(contracts.workspaceId, ws));
    expect(contract!.status).toBe("signed");
    expect(storage.objects.has(contract!.signedPdfKey!)).toBe(true);
    const audit = await db
      .select()
      .from(signatureEvents)
      .where(eq(signatureEvents.contractId, contract!.id));
    expect(audit).toHaveLength(1);
    expect(audit[0]!.ipAddress).toBe("198.51.100.24");

    const [invoice] = await db.select().from(invoices).where(eq(invoices.workspaceId, ws));
    expect(invoice!.status).toBe("partial");
    expect(await db.$count(payments, eq(payments.workspaceId, ws))).toBe(1);
    const [listed] = await listInvoicesForProject(db, ws, invoice!.projectId);
    expect(listed).toMatchObject({ total: 280_000, paid: 70_000 });

    const allForms = await db.select().from(forms).where(eq(forms.workspaceId, ws));
    expect(allForms.map((f) => f.kind).sort()).toEqual(["lead", "questionnaire"]);

    // The one queued reminder: the invoice reminder run, waiting three days.
    const runs = await db.select().from(workflowRuns).where(eq(workflowRuns.workspaceId, ws));
    expect(runs).toHaveLength(1);
    expect(runs[0]!.status).toBe("running");
    expect(runs[0]!.nextRunAt.getTime()).toBeGreaterThan(Date.now() + 2 * 86_400_000);

    // Every email is invented.
    const emails = (await db.select().from(clients).where(eq(clients.workspaceId, ws))).map(
      (c) => c.email,
    );
    expect(emails.every((e) => e?.endsWith("@example.com"))).toBe(true);

    // The demo owner is the first user, so self-host sign-up closes.
    expect(await isSignupOpen(db, { deployment: "self_host", allowSignup: false })).toBe(false);
  });

  it("adds nothing when run again", async () => {
    const before = await db.select({ n: count() }).from(clients);
    const again = await seedDemo(db, {
      storage: memoryStorage(),
      buildPdf: buildSignedContractPdf,
      password: PASSWORD,
      deployment: "self_host",
      now: NOW,
    });
    expect(again.status).toBe("exists");
    expect(await db.select({ n: count() }).from(clients)).toEqual(before);
    const [owner] = await db.select().from(users).where(eq(users.email, DEMO_EMAIL));
    expect(owner).toBeDefined();
  });
});
