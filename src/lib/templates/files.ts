import { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import {
  DISCLAIMER,
  downloadSections,
  TEMPLATE_NAME,
  TEMPLATE_VERSION,
} from "./photography-contract";

// Files carry the template's version date, not the time they were built, so
// the same template always gives the same dates inside the file.
const VERSION_DATE = new Date(`${TEMPLATE_VERSION}T00:00:00Z`);
const FOOTER = `Clientoro photography contract template, version ${TEMPLATE_VERSION}. Free to use and change.`;

export async function photographyContractDocx(): Promise<Uint8Array> {
  const body: Paragraph[] = [
    new Paragraph({ text: TEMPLATE_NAME, heading: HeadingLevel.TITLE }),
    new Paragraph({
      children: [new TextRun({ text: `Before you use this: ${DISCLAIMER}`, italics: true })],
      spacing: { after: 240 },
    }),
  ];
  for (const s of downloadSections()) {
    body.push(new Paragraph({ text: s.heading, heading: HeadingLevel.HEADING_2 }));
    for (const p of s.paragraphs) body.push(new Paragraph({ text: p, spacing: { after: 120 } }));
  }
  body.push(
    new Paragraph({
      text: "Client: ____________________   Date: __________",
      spacing: { before: 360 },
    }),
    new Paragraph({ text: "Photographer: ____________________   Date: __________" }),
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { before: 480 },
      children: [new TextRun({ text: FOOTER, size: 16 })],
    }),
  );
  const doc = new Document({
    creator: "Clientoro",
    title: TEMPLATE_NAME,
    description: DISCLAIMER,
    sections: [{ children: body }],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 64;
const INK = rgb(0.149, 0.196, 0.322);

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function photographyContractPdf(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(TEMPLATE_NAME);
  pdf.setAuthor("Clientoro");
  pdf.setSubject(DISCLAIMER);
  pdf.setCreationDate(VERSION_DATE);
  pdf.setModificationDate(VERSION_DATE);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const width = PAGE.width - MARGIN * 2;
  let page = pdf.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.height - MARGIN;

  const write = (text: string, font: PDFFont, size: number, gapAfter: number) => {
    for (const line of wrap(text, font, size, width)) {
      if (y < MARGIN + size) {
        page = pdf.addPage([PAGE.width, PAGE.height]);
        y = PAGE.height - MARGIN;
      }
      page.drawText(line, { x: MARGIN, y: y - size, size, font, color: INK });
      y -= size * 1.45;
    }
    y -= gapAfter;
  };

  write(TEMPLATE_NAME, bold, 20, 10);
  write(`Before you use this: ${DISCLAIMER}`, italic, 9.5, 14);
  for (const s of downloadSections()) {
    write(s.heading, bold, 11.5, 2);
    for (const p of s.paragraphs) write(p, regular, 10.5, 6);
    y -= 6;
  }
  write("Client: ____________________   Date: __________", regular, 10.5, 10);
  write("Photographer: ____________________   Date: __________", regular, 10.5, 20);
  write(FOOTER, regular, 8, 0);
  return pdf.save({ useObjectStreams: false });
}
