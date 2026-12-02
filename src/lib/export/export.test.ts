import { getTableColumns, getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import * as schema from "@/db/schema";
import { strFromU8, unzipSync } from "fflate";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  auditLog,
  bookingLinks,
  contracts,
  formRequests,
  forms,
  invoices,
  portalLinks,
  proposals,
  stripeConnections,
  workspaces,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { seedDemo } from "@/lib/demo/seed";
import { memoryStorage } from "@/lib/storage";
import { createTestDb } from "@/test/db";
import { createClientRow, createWorkspace } from "@/test/factories";
import {
  EXPORT_TABLES,
  exportedColumns,
  exportTableNames,
  exportWorkspace,
} from "./workspace-export";

vi.mock("server-only", () => ({}));
const { buildSignedContractPdf } = await import("@/lib/pdf/signed-contract");

let db: AnyDb;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

const SECRETISH = /token|secret|hash|password|encrypted|key/i;

describe("export column lists", () => {
  it("decides every column that looks secret", () => {
    for (const spec of EXPORT_TABLES) {
      const exported = Object.keys(exportedColumns(spec));
      const keep = new Set(spec.keep ?? []);
      const undecided = exported.filter((c) => SECRETISH.test(c) && !keep.has(c));
      expect(undecided, spec.name).toEqual([]);
    }
  });

  it("covers every workspace table except the secret ones", () => {
    const excluded = [
      "calendar_connections",
      "portal_links",
      "stripe_connections",
      "workspace_members",
    ];
    const workspaceTables = (Object.values(schema) as unknown[])
      .filter((v): v is PgTable => is(v, PgTable))
      .filter((t) => "workspaceId" in getTableColumns(t))
      .map((t) => getTableName(t))
      .filter((n) => !excluded.includes(n))
      .sort();
    expect(exportTableNames().sort()).toEqual(workspaceTables);
  });
});

/** Puts a stand-in PDF at every signed contract's storage key. */
async function seedFilesFrom(workspaceId: string, storage: ReturnType<typeof memoryStorage>) {
  const rows = await db
    .select({ key: contracts.signedPdfKey, ws: contracts.workspaceId })
    .from(contracts);
  for (const r of rows) {
    if (r.key && r.ws === workspaceId) {
      await storage.put(
        r.key,
        new TextEncoder().encode("%PDF-1.7 stand-in, larger than ten bytes"),
        "application/pdf",
      );
    }
  }
}

describe("workspace export", () => {
  it("holds the studio's own data and files, nothing of another studio, and no secrets", async () => {
    const storage = memoryStorage();
    const seeded = await seedDemo(db, {
      storage,
      buildPdf: buildSignedContractPdf,
      password: "local-demo-password-for-tests",
      deployment: "self_host",
      now: new Date("2026-12-02T10:00:00Z"),
    });
    expect(seeded.status).toBe("created");
    const [demo] = await db.select().from(workspaces);
    const other = await createWorkspace(db);
    await createClientRow(db, other.workspace.id, {
      name: "Somebody Else",
      email: "else@example.net",
    });

    // Known secret-like values that must never appear.
    const marker = "do-not-export-marker-7f3a";
    await db.insert(stripeConnections).values({
      workspaceId: demo!.id,
      accountIdEncrypted: `${marker}-account`,
      secretKeyEncrypted: `${marker}-key`,
      webhookToken: `${marker}-webhook`,
    });
    const tokens = [
      ...(await db.select({ t: proposals.token }).from(proposals)),
      ...(await db.select({ t: contracts.token }).from(contracts)),
      ...(await db.select({ t: invoices.token }).from(invoices)),
      ...(await db.select({ t: forms.token }).from(forms)),
      ...(await db.select({ t: formRequests.token }).from(formRequests)),
      ...(await db.select({ t: bookingLinks.token }).from(bookingLinks)),
      ...(await db.select({ t: portalLinks.tokenHash }).from(portalLinks)),
    ].map((r) => r.t);
    expect(tokens.length).toBeGreaterThan(4);

    const result = await exportWorkspace(db, storage, demo!.id, {
      actorId: null,
      now: new Date("2026-12-03T09:00:00Z"),
    });
    const entries = unzipSync(result.zip);
    const raw = strFromU8(entries["data.json"]!);
    const data = JSON.parse(raw);

    expect(data.clients).toHaveLength(8);
    expect(data.projects).toHaveLength(6);
    expect(data.contract_templates.length).toBeGreaterThanOrEqual(2);
    expect(data.contracts[0].renderedBody).toBeTruthy();
    expect(data.signature_events).toHaveLength(1);
    expect(raw).not.toContain("Somebody Else");
    expect(raw).not.toContain(marker);
    for (const t of tokens) expect(raw).not.toContain(t);

    const manifest = JSON.parse(strFromU8(entries["manifest.json"]!));
    const signed = manifest.files.find((f: { kind: string }) => f.kind === "signed_contract");
    expect(signed.status).toBe("included");
    expect(strFromU8(entries[signed.path]!.subarray(0, 5))).toBe("%PDF-");
    expect(result.fileName).toMatch(/^clientoro-export-northlight-studio-2026-12-03\.zip$/);

    const [audit] = await db.select().from(auditLog);
    expect(audit).toMatchObject({ workspaceId: demo!.id, kind: "workspace_exported" });
  });

  it("lists missing and oversized files instead of failing", async () => {
    const [demo] = await db.select().from(workspaces).limit(1);
    const empty = memoryStorage();
    const result = await exportWorkspace(db, empty, demo!.id, { actorId: null });
    const manifest = JSON.parse(strFromU8(unzipSync(result.zip)["manifest.json"]!));
    expect(manifest.files.length).toBeGreaterThan(0);
    expect(manifest.files.every((f: { status: string }) => f.status === "missing")).toBe(true);
    expect(result.files.missing).toBe(manifest.files.length);
  });

  it("skips files past the size cap and says so", async () => {
    const [demo] = await db.select().from(workspaces).limit(1);
    const storage = memoryStorage();
    await seedFilesFrom(demo!.id, storage);
    const result = await exportWorkspace(db, storage, demo!.id, {
      actorId: null,
      maxFileBytes: 10,
    });
    const entries = unzipSync(result.zip);
    const manifest = JSON.parse(strFromU8(entries["manifest.json"]!));
    const signed = manifest.files.find((f: { kind: string }) => f.kind === "signed_contract");
    expect(signed.status).toBe("skipped_too_large");
    expect(entries[signed.path]).toBeUndefined();
    expect(result.files.skipped).toBeGreaterThan(0);
  });
});
