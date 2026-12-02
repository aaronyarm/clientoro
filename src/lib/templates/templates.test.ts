import { inflateRawSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";
import { extractText, getDocumentProxy } from "unpdf";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AnyDb } from "@/db/types";
import { addPhotographyStarter } from "@/lib/docs/contract-templates";
import { createContract, previewContract, getContract, sendContract } from "@/lib/docs/contracts";
import { unknownMergeFields } from "@/lib/esign/merge";
import { createTestDb } from "@/test/db";
import { createClientRow, createProjectRow, createWorkspace } from "@/test/factories";
import { photographyContractDocx, photographyContractPdf } from "./files";
import { DISCLAIMER, downloadSections, inAppBody } from "./photography-contract";

/** Reads one file out of a zip (the DOCX), enough for a test. */
function unzipEntry(zip: Uint8Array, name: string): string {
  const buf = Buffer.from(zip);
  let offset = 0;
  while (offset < buf.length - 30 && buf.readUInt32LE(offset) === 0x04034b50) {
    const method = buf.readUInt16LE(offset + 8);
    const size = buf.readUInt32LE(offset + 18);
    const nameLength = buf.readUInt16LE(offset + 26);
    const extraLength = buf.readUInt16LE(offset + 28);
    const entry = buf.toString("utf8", offset + 30, offset + 30 + nameLength);
    const start = offset + 30 + nameLength + extraLength;
    const data = buf.subarray(start, start + size);
    if (entry === name) return (method === 8 ? inflateRawSync(data) : data).toString("utf8");
    offset = start + size;
  }
  throw new Error(`${name} not found`);
}

describe("photography contract template", () => {
  it("uses blanks in downloads and only known merge fields in the app", () => {
    const download = JSON.stringify(downloadSections());
    expect(download).not.toContain("{{");
    expect(download).toContain("[Client name]");
    expect(unknownMergeFields(inAppBody())).toEqual([]);
    expect(inAppBody()).toContain("{{client.name}}");
    // A client signing in the browser has no box to tick.
    expect(inAppBody()).not.toContain("[ ]");
  });

  it("puts the lawyer-review disclaimer inside the PDF", async () => {
    const bytes = await photographyContractPdf();
    const { text } = await extractText(await getDocumentProxy(bytes.slice()), {
      mergePages: true,
    });
    const flat = text.replace(/\s+/g, " ");
    expect(flat).toContain("not legal advice");
    expect(flat).toContain("Have a lawyer where you work review");
    expect(flat).toContain("[Client name]");
    // The file carries the template's version date, not the build time.
    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getCreationDate()?.toISOString()).toBe("2026-12-02T00:00:00.000Z");
  });

  it("puts the disclaimer inside the DOCX", async () => {
    const xml = unzipEntry(await photographyContractDocx(), "word/document.xml");
    expect(xml).toContain(DISCLAIMER);
    expect(xml).toContain("[Client name]");
  });
});

describe("photography contract in a studio", () => {
  let db: AnyDb;
  let close: () => Promise<void>;
  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  afterAll(() => close());

  it("becomes a contract that can be sent", async () => {
    const { workspace, user } = await createWorkspace(db);
    const client = await createClientRow(db, workspace.id, { name: "Rhea Linton" });
    const project = await createProjectRow(db, workspace.id, client.id, {
      title: "Linton wedding",
      eventDate: "2027-06-12",
    });
    const template = await addPhotographyStarter(db, workspace.id);
    const contract = (await createContract(db, workspace.id, project.id, template.id))!;
    const detail = (await getContract(db, workspace.id, contract.id))!;
    const preview = await previewContract(db, workspace.id, detail, "2026-12-02");
    expect(preview.unknown).toEqual([]);
    const sent = await sendContract(db, workspace.id, user.id, contract.id, "2026-12-02");
    expect(sent.ok).toBe(true);
    expect(sent.ok && sent.value.contract.renderedBody).toContain("Rhea Linton");
  });
});
