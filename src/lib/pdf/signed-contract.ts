import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { parseDocument } from "@/lib/esign/document";

export type SignedContractInput = {
  contractId: string;
  studioName: string;
  title: string;
  body: string;
  documentHash: string;
  signer: { name: string; email: string | null };
  signature: { method: "typed" | "drawn"; imagePng?: Uint8Array | null };
  audit: { signedAt: Date; ipAddress: string | null; userAgent: string | null };
};

const PAGE = { width: 595.28, height: 841.89 }; // A4
const MARGIN = 60;
const INK = rgb(0.149, 0.196, 0.322); // #263252
const MUTED = rgb(0.39, 0.37, 0.43);
const RULE = rgb(0.85, 0.8, 0.77);

let fontCache: Promise<[Uint8Array, Uint8Array]> | null = null;
function loadFonts() {
  // DejaVu Sans covers Latin, Greek, Cyrillic, Hebrew and Arabic letters. See assets/fonts.
  fontCache ??= Promise.all([
    readFile(path.join(process.cwd(), "assets/fonts/DejaVuSans.ttf")),
    readFile(path.join(process.cwd(), "assets/fonts/DejaVuSans-Bold.ttf")),
  ]);
  return fontCache;
}

/** Splits text into lines that fit the width, keeping the author's line breaks. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const raw of text.split("\n")) {
    let line = "";
    for (const word of raw.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      // A single word longer than the line (a hash, a URL) is broken by characters.
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > width) {
        // Binary search for the longest prefix that fits.
        let lo = 1;
        let hi = rest.length - 1;
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          if (font.widthOfTextAtSize(rest.slice(0, mid), size) <= width) lo = mid;
          else hi = mid - 1;
        }
        const cut = lo;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

class Writer {
  page!: PDFPage;
  y = 0;
  constructor(
    private doc: PDFDocument,
    private fonts: { regular: PDFFont; bold: PDFFont },
  ) {
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage([PAGE.width, PAGE.height]);
    this.y = PAGE.height - MARGIN;
  }
  ensure(height: number) {
    if (this.y - height < MARGIN + 24) this.newPage();
  }
  text(
    value: string,
    opts: { size?: number; bold?: boolean; color?: typeof INK; gap?: number } = {},
  ) {
    const size = opts.size ?? 10.5;
    const font = opts.bold ? this.fonts.bold : this.fonts.regular;
    const leading = size * 1.45;
    for (const line of wrap(value, font, size, PAGE.width - MARGIN * 2)) {
      this.ensure(leading);
      this.y -= leading;
      this.page.drawText(line, { x: MARGIN, y: this.y, size, font, color: opts.color ?? INK });
    }
    this.y -= opts.gap ?? 0;
  }
  rule(gap = 14) {
    this.ensure(gap * 2);
    this.y -= gap;
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: PAGE.width - MARGIN, y: this.y },
      thickness: 0.6,
      color: RULE,
    });
    this.y -= gap;
  }
  space(h: number) {
    this.y -= h;
  }
}

/**
 * Builds the signed PDF: the frozen contract text, the signature, and an audit
 * page. Dates are pinned to the signing time so metadata does not drift.
 */
export async function buildSignedContractPdf(input: SignedContractInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.registerFontkit(fontkit);
  const [regularBytes, boldBytes] = await loadFonts();
  const fonts = {
    regular: await doc.embedFont(regularBytes, { subset: true }),
    bold: await doc.embedFont(boldBytes, { subset: true }),
  };
  doc.setTitle(input.title);
  doc.setAuthor(input.studioName);
  doc.setSubject(`Signed contract ${input.contractId}`);
  doc.setProducer("Clientoro");
  doc.setCreator("Clientoro");
  doc.setCreationDate(input.audit.signedAt);
  doc.setModificationDate(input.audit.signedAt);

  const w = new Writer(doc, fonts);
  w.text(input.studioName, { size: 9.5, color: MUTED, gap: 6 });
  w.text(input.title, { size: 20, bold: true, gap: 4 });
  w.rule();

  for (const block of parseDocument(input.body)) {
    if (block.kind === "heading") {
      w.space(6);
      w.text(block.text, { size: 12, bold: true, gap: 4 });
    } else {
      w.text(block.text, { gap: 8 });
    }
  }

  // Signature block, kept together on one page.
  w.ensure(input.signature.method === "drawn" ? 190 : 150);
  w.rule(18);
  w.text("Signed by the client", { size: 9.5, color: MUTED, gap: 6 });
  if (input.signature.method === "drawn" && input.signature.imagePng) {
    const image = await doc.embedPng(input.signature.imagePng);
    const scaled = image.scaleToFit(220, 80);
    w.ensure(scaled.height + 10);
    w.y -= scaled.height;
    w.page.drawImage(image, { x: MARGIN, y: w.y, width: scaled.width, height: scaled.height });
    w.space(6);
  } else {
    w.text(input.signer.name, { size: 22, gap: 2 });
  }
  w.text(input.signer.name, { bold: true });
  w.text(
    `Signed electronically on ${input.audit.signedAt.toISOString().replace("T", " ").slice(0, 19)} UTC`,
    {
      color: MUTED,
    },
  );

  // Audit page
  w.newPage();
  w.text("Signature audit trail", { size: 16, bold: true, gap: 4 });
  w.text(
    "This page records how the document above was signed. It is a simple electronic signature.",
    { color: MUTED },
  );
  w.rule();
  const rows: [string, string][] = [
    ["Document", input.title],
    ["Contract ID", input.contractId],
    ["Document SHA-256", input.documentHash],
    ["Signer", input.signer.name],
    ["Signer email", input.signer.email ?? "not recorded"],
    ["Method", input.signature.method === "drawn" ? "Drawn signature" : "Typed name"],
    ["Consent", 'The signer ticked "I agree to sign electronically" before signing.'],
    ["Signed at", input.audit.signedAt.toISOString()],
    ["IP address", input.audit.ipAddress ?? "not recorded"],
    ["Browser", input.audit.userAgent ?? "not recorded"],
  ];
  for (const [label, value] of rows) {
    w.text(label, { size: 9, color: MUTED });
    w.text(value, { gap: 8 });
  }
  w.rule();
  w.text(
    "The SHA-256 above fingerprints the exact contract text shown to the signer. Any change to that text gives a different value.",
    { size: 9, color: MUTED },
  );

  // Page numbers
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    const label = `${i + 1} / ${pages.length}`;
    page.drawText(label, {
      x: PAGE.width - MARGIN - fonts.regular.widthOfTextAtSize(label, 8),
      y: MARGIN / 2,
      size: 8,
      font: fonts.regular,
      color: MUTED,
    });
  });

  return doc.save({ useObjectStreams: false });
}

/** PNG files start with these 8 bytes. */
export function isPng(bytes: Uint8Array): boolean {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return bytes.length > 8 && sig.every((b, i) => bytes[i] === b);
}
