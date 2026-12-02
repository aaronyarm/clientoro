import type { Contract } from "@/db/schema";

/** A private, non-cached PDF download. Says whether the bytes still match the hash recorded at signing. */
export function pdfResponse(pdf: { bytes: Uint8Array; verified: boolean }, contract: Contract) {
  const name =
    (contract.renderedTitle ?? "contract")
      .replace(/[^\w\- ]+/g, "")
      .trim()
      .slice(0, 80) || "contract";
  return new Response(Buffer.from(pdf.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name} (signed).pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      "X-Signed-Pdf-Sha256": contract.signedPdfSha256 ?? "",
      "X-Signed-Pdf-Verified": String(pdf.verified),
    },
  });
}
