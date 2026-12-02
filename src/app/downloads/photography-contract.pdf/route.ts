import { connection } from "next/server";
import { photographyContractPdf } from "@/lib/templates/files";

export async function GET() {
  // Built per request: the file libraries read the clock, which a prerender refuses.
  await connection();
  return new Response(Buffer.from(await photographyContractPdf()), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": 'attachment; filename="photography-contract-template.pdf"',
      "cache-control": "public, max-age=3600",
    },
  });
}
