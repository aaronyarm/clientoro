import { PDFDocument } from "pdf-lib";
import { describe, expect, it, vi } from "vitest";
import { sha256Hex } from "@/lib/esign/hash";

vi.mock("server-only", () => ({}));
const { buildSignedContractPdf, isPng } = await import("./signed-contract");

const base = {
  contractId: "6f1c2f9e-0000-4000-8000-000000000000",
  studioName: "Northlight Studio",
  title: "Wedding photography agreement",
  body: "# Coverage\n\nEight hours of coverage on the day.\n\n# Fees\n\nTotal £2,500.00, deposit €500 and ¥0.",
  documentHash: "a".repeat(64),
  signer: { name: "Harriet Vale", email: "harriet@example.com" },
  signature: { method: "typed" as const },
  audit: {
    signedAt: new Date("2026-12-02T10:00:00Z"),
    ipAddress: "203.0.113.7",
    userAgent: "Test",
  },
};

describe("signed contract PDF", () => {
  it("builds a two-page PDF with the audit page", async () => {
    const bytes = await buildSignedContractPdf(base);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getTitle()).toBe(base.title);
  });

  it("handles names outside Latin-1 (Hebrew, Arabic, Cyrillic, Greek)", async () => {
    const bytes = await buildSignedContractPdf({
      ...base,
      signer: { name: "נועה כהן · Оля · Ελένη · ليلى", email: null },
      body: "Client: נועה כהן\n\nПривет. Γειά σου.",
    });
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it("wraps very long words such as hashes and URLs", async () => {
    const bytes = await buildSignedContractPdf({ ...base, body: "x".repeat(2000) });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThanOrEqual(2);
  });

  it("any byte change changes the PDF hash", async () => {
    const bytes = await buildSignedContractPdf(base);
    const tampered = new Uint8Array(bytes);
    tampered[tampered.length - 20] ^= 1;
    expect(sha256Hex(tampered)).not.toBe(sha256Hex(bytes));
  });

  it("recognises PNG bytes", () => {
    expect(isPng(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe(true);
    expect(isPng(new TextEncoder().encode("<svg></svg>"))).toBe(false);
  });
});
