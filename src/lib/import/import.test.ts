import { readFileSync } from "node:fs";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clients, imports, notes, projects, workflowRuns } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { memoryMailer } from "@/lib/email";
import { tick } from "@/lib/workflows/engine";
import {
  ensureDefaultWorkflows,
  listWorkflows,
  setWorkflowEnabled,
} from "@/lib/workflows/workflows";
import { createTestDb } from "@/test/db";
import { createWorkspace } from "@/test/factories";
import { readCsv } from "./csv";
import { createImport, getImport, runImport } from "./imports";
import { checkMapping, guessMapping, parseDate, parseStage } from "./mapping";

let db: AnyDb;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

const fixture = (name: string) =>
  new Uint8Array(readFileSync(join(process.cwd(), "src/db/fixtures/imports", name)));
const bytes = (text: string) => new TextEncoder().encode(text);

async function importFile(
  workspaceId: string,
  userId: string,
  file: string,
  kind: "contacts" | "projects",
  source: "honeybook" | "dubsado" | "other",
  dateOrder: "mdy" | "dmy" = "mdy",
) {
  const created = await createImport(db, workspaceId, userId, {
    source,
    kind,
    fileName: file,
    bytes: fixture(file),
  });
  if (!created.ok) throw new Error(created.error);
  const ran = await runImport(db, workspaceId, userId, created.value.id, {
    mapping: created.value.mapping,
    dateOrder,
  });
  if (!ran.ok) throw new Error(ran.error);
  return ran.value;
}

describe("importer", () => {
  it("imports the HoneyBook-style fixtures: 10 contacts, then 5 projects; a second run adds nothing", async () => {
    const { workspace, user } = await createWorkspace(db);
    await ensureDefaultWorkflows(db, workspace.id);
    for (const wf of await listWorkflows(db, workspace.id)) {
      // Turn every default on (the proposal one gets no package, so it can't): nothing may run.
      await setWorkflowEnabled(db, workspace.id, wf.id, true, new Date(Date.now() - 1000));
    }

    const contacts = await importFile(
      workspace.id,
      user.id,
      "honeybook-contacts.csv",
      "contacts",
      "honeybook",
    );
    expect(contacts.status).toBe("done");
    expect(contacts.imported + contacts.review).toBe(10);
    expect(contacts.skipped).toBe(0);
    expect(contacts.rows).toBeNull();
    const all = await db.select().from(clients).where(eq(clients.workspaceId, workspace.id));
    expect(all).toHaveLength(10);
    const maya = all.find((c) => c.email === "maya.okafor@example.com")!;
    expect(maya.name).toBe("Maya Okafor");
    expect(maya.phone).toBe("(555) 010-0101");
    expect(maya.address).toBe("12 Linden Row, Portland, OR, 97201");
    expect(maya.notes).toContain("Event date: 2027-06-14");
    expect(maya.notes).toContain("Notes: Garden ceremony, about 80 guests");
    expect(all.find((c) => c.email === "tomasz.wojcik@example.com")!.name).toBe("Tomasz Wójcik");

    const projectRun = await importFile(
      workspace.id,
      user.id,
      "honeybook-projects.csv",
      "projects",
      "honeybook",
    );
    expect(projectRun.status).toBe("done");
    expect(projectRun.imported + projectRun.review).toBe(5);
    const list = await db.select().from(projects).where(eq(projects.workspaceId, workspace.id));
    expect(list).toHaveLength(5);
    const wedding = list.find((p) => p.title === "Okafor wedding")!;
    expect(wedding).toMatchObject({ clientId: maya.id, eventDate: "2027-06-14", stage: "booked" });
    expect(list.find((p) => p.title === "Fernsby family session")!.stage).toBe("delivered");
    expect(list.find((p) => p.title === "Reyes Bakery brand shoot")!.stage).toBe("proposal");
    // One new client came with a project.
    expect(
      await db.select().from(clients).where(eq(clients.workspaceId, workspace.id)),
    ).toHaveLength(11);
    const [note] = await db.select().from(notes).where(eq(notes.projectId, wedding.id));
    expect(note!.body).toContain("Total: $4,800.00, Paid: $1,200.00");
    expect(projectRun.report.find((r) => r.projectId === wedding.id)!.outcome).toBe("review");

    // The same files again: everything is skipped.
    const again = await importFile(
      workspace.id,
      user.id,
      "honeybook-contacts.csv",
      "contacts",
      "honeybook",
    );
    expect(again.skipped).toBe(10);
    const againProjects = await importFile(
      workspace.id,
      user.id,
      "honeybook-projects.csv",
      "projects",
      "honeybook",
    );
    expect(againProjects.skipped).toBe(5);
    expect(
      await db.select().from(projects).where(eq(projects.workspaceId, workspace.id)),
    ).toHaveLength(5);

    // Importing never starts a workflow or sends an email.
    const mailer = memoryMailer();
    await tick(db, { mailer, url: (p) => p });
    const wfIds = (await listWorkflows(db, workspace.id)).map((w) => w.id);
    for (const id of wfIds) {
      expect(
        await db.select().from(workflowRuns).where(eq(workflowRuns.workflowId, id)),
      ).toHaveLength(0);
    }
    expect(mailer.sent).toHaveLength(0);
  });

  it("imports the Dubsado-style fixtures with first and last names and day-first dates", async () => {
    const { workspace, user } = await createWorkspace(db);
    const contacts = await importFile(
      workspace.id,
      user.id,
      "dubsado-contacts.csv",
      "contacts",
      "dubsado",
      "dmy",
    );
    expect(contacts.imported + contacts.review).toBe(10);
    const [nadia] = await db
      .select()
      .from(clients)
      .where(eq(clients.email, "nadia.haddad@example.com"));
    expect(nadia!.name).toBe("Nadia Haddad");
    expect(nadia!.address).toBe("3 Cedar Court, Toronto, ON, M5V 2T6, Canada");
    expect(nadia!.notes).toContain("Lead source: Instagram");
    const projectRun = await importFile(
      workspace.id,
      user.id,
      "dubsado-projects.csv",
      "projects",
      "dubsado",
      "dmy",
    );
    expect(projectRun.imported + projectRun.review).toBe(5);
    const [haddad] = await db.select().from(projects).where(eq(projects.title, "Haddad wedding"));
    expect(haddad).toMatchObject({ eventDate: "2027-08-14", stage: "booked", clientId: nadia!.id });
    const [calloway] = await db
      .select()
      .from(projects)
      .where(eq(projects.title, "Calloway engagement"));
    expect(calloway!.stage).toBe("proposal");
  });

  it("reports each row: imported, skipped or needs review", async () => {
    const { workspace, user } = await createWorkspace(db);
    const run = await importFile(
      workspace.id,
      user.id,
      "mixed-problems.csv",
      "contacts",
      "other",
      "dmy",
    );
    const byRow = Object.fromEntries(run.report.map((r) => [r.row, r]));
    expect(byRow[2]).toMatchObject({ outcome: "review" });
    expect(byRow[2]!.message).toContain("event date couldn't be read");
    expect(byRow[3]).toBeUndefined(); // the empty row is dropped
    expect(byRow[4]).toMatchObject({ outcome: "review" });
    expect(byRow[4]!.message).toContain("email isn't valid");
    expect(byRow[5]).toMatchObject({ outcome: "review" });
    expect(byRow[5]!.message).toContain("no name");
    expect(byRow[6]).toMatchObject({
      outcome: "skipped",
      message: "A client with this email already exists.",
    });
    // The report keeps no names or emails.
    expect(JSON.stringify(run.report)).not.toMatch(/Wren|Linden|example\.com/);
  });

  it("matches projects to imported contacts by name when the file has no emails", async () => {
    const { workspace, user } = await createWorkspace(db);
    await importFile(workspace.id, user.id, "honeybook-contacts.csv", "contacts", "honeybook");
    const csv = [
      "Project,Client,Date,Stage",
      "Okafor wedding,Maya Okafor,06/14/2027,Booked",
      "Reyes shoot,daniel reyes,not a date,Purple",
      "Mystery job,Nobody Known,,",
    ].join("\n");
    const created = await createImport(db, workspace.id, user.id, {
      source: "other",
      kind: "projects",
      fileName: "p.csv",
      bytes: bytes(csv),
    });
    if (!created.ok) throw new Error(created.error);
    const run = await runImport(db, workspace.id, user.id, created.value.id, {
      mapping: created.value.mapping,
      dateOrder: "mdy",
    });
    if (!run.ok) throw new Error(run.error);
    // Two found their contacts; only the unknown name added a client.
    expect(
      await db.select().from(clients).where(eq(clients.workspaceId, workspace.id)),
    ).toHaveLength(11);
    const [maya] = await db
      .select()
      .from(clients)
      .where(
        and(eq(clients.workspaceId, workspace.id), eq(clients.email, "maya.okafor@example.com")),
      );
    expect(run.value.report[0]!.clientId).toBe(maya!.id);
    // The report never repeats what was in the cells.
    expect(JSON.stringify(run.value.report)).not.toMatch(/not a date|Purple|Okafor|Reyes|Nobody/i);
    expect(run.value.report[1]!.message).toContain("the date couldn't be read");
  });

  it("refuses bad files with a clear message", async () => {
    const { workspace, user } = await createWorkspace(db);
    const upload = (b: Uint8Array) =>
      createImport(db, workspace.id, user.id, {
        source: "other",
        kind: "contacts",
        fileName: "x.csv",
        bytes: b,
      });
    expect(await upload(new Uint8Array())).toMatchObject({ ok: false, code: "empty" });
    expect(await upload(fixture("bad-header-only.csv"))).toMatchObject({
      ok: false,
      code: "no_rows",
    });
    expect(await upload(fixture("bad-ragged.csv"))).toMatchObject({
      ok: false,
      code: "malformed",
      line: 2,
    });
    expect(await upload(fixture("bad-unclosed-quote.csv"))).toMatchObject({
      ok: false,
      code: "malformed",
    });
    expect(await upload(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]))).toMatchObject({
      ok: false,
      code: "spreadsheet",
    });
    expect(await upload(new Uint8Array([0x41, 0, 0x42]))).toMatchObject({
      ok: false,
      code: "not_text",
    });
    expect(await upload(new Uint8Array(2 * 1024 * 1024 + 1).fill(0x41))).toMatchObject({
      ok: false,
      code: "too_big",
    });
    const many = `Name,Email\n${"a,b\n".repeat(5001)}`;
    expect(await upload(bytes(many))).toMatchObject({ ok: false, code: "too_many_rows" });
    expect(await db.select().from(imports).where(eq(imports.workspaceId, workspace.id))).toEqual(
      [],
    );
  });

  it("reads a BOM, Excel's windows-1252 text and quoted newlines", () => {
    const bom = readCsv(bytes("﻿Name,Email\nAda,ada@example.com\n"));
    expect(bom).toMatchObject({ ok: true, headers: ["Name", "Email"] });
    const latin = new Uint8Array([...bytes("Name\n"), 0x49, 0x6e, 0xe8, 0x73, 0x0a]); // "Inès" in cp1252
    expect(readCsv(latin)).toMatchObject({ ok: true, rows: [["Inès"]] });
    const quoted = readCsv(bytes('Name,Notes\nAda,"line one\nline two"\n'));
    expect(quoted).toMatchObject({ ok: true, rows: [["Ada", "line one\nline two"]] });
  });

  it("runs once, and checks the columns sent back by the browser", async () => {
    const { workspace, user } = await createWorkspace(db);
    const other = await createWorkspace(db);
    const created = await createImport(db, workspace.id, user.id, {
      source: "honeybook",
      kind: "contacts",
      fileName: "c.csv",
      bytes: fixture("honeybook-contacts.csv"),
    });
    if (!created.ok) throw new Error();
    const id = created.value.id;
    expect(
      await runImport(db, other.workspace.id, other.user.id, id, {
        mapping: created.value.mapping,
        dateOrder: "mdy",
      }),
    ).toEqual({
      ok: false,
      error: "Import not found.",
    });
    for (const mapping of [
      { name: 99 },
      { name: -1 },
      { name: "0" },
      { name: 0.5 },
      { notes: [1, 42] },
      null,
      {},
    ]) {
      expect(
        (await runImport(db, workspace.id, user.id, id, { mapping, dateOrder: "mdy" })).ok,
      ).toBe(false);
    }
    expect(
      (
        await runImport(db, workspace.id, user.id, id, {
          mapping: created.value.mapping,
          dateOrder: "ydm",
        })
      ).ok,
    ).toBe(false);
    expect((await getImport(db, workspace.id, id))!.status).toBe("mapping");
    const runs = await Promise.all([
      runImport(db, workspace.id, user.id, id, {
        mapping: created.value.mapping,
        dateOrder: "mdy",
      }),
      runImport(db, workspace.id, user.id, id, {
        mapping: created.value.mapping,
        dateOrder: "mdy",
      }),
    ]);
    expect(runs.filter((r) => r.ok)).toHaveLength(1);
    expect(
      await db.select().from(clients).where(eq(clients.workspaceId, workspace.id)),
    ).toHaveLength(10);
  });

  it("guesses columns, reads dates and stages", () => {
    expect(
      guessMapping("contacts", ["First Name", "Last Name", "E-mail", "Notes", "Tags"]),
    ).toMatchObject({
      name: null,
      firstName: 0,
      lastName: 1,
      email: 2,
      notes: [3, 4],
    });
    expect(checkMapping("contacts", ["Phone"], { phone: 0 })).toEqual({
      ok: false,
      error: "Choose a column for the name or the email.",
    });
    expect(parseDate("06/07/2027", "mdy")).toBe("2027-06-07");
    expect(parseDate("06/07/2027", "dmy")).toBe("2027-07-06");
    expect(parseDate("2027-06-07T10:00:00Z", "dmy")).toBe("2027-06-07");
    expect(parseDate("31/02/2027", "dmy")).toBeNull();
    expect(parseDate("June 14, 2027", "dmy")).toBe("2027-06-14");
    expect(parseDate("14 Jun 2027", "mdy")).toBe("2027-06-14");
    expect(parseDate("1/2/27", "mdy")).toBe("2027-01-02");
    expect(parseDate("soon", "mdy")).toBeNull();
    expect(parseStage("Proposal Sent")).toBe("proposal");
    expect(parseStage("Retained")).toBe("booked");
    expect(parseStage("Lost")).toBe("archived");
    expect(parseStage("Purple")).toBeNull();
  });
});
