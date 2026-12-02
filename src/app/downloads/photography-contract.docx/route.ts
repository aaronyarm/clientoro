import { connection } from "next/server";
import { photographyContractDocx } from "@/lib/templates/files";

export async function GET() {
  // Built per request: the file libraries read the clock, which a prerender refuses.
  await connection();
  return new Response(Buffer.from(await photographyContractDocx()), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": 'attachment; filename="photography-contract-template.docx"',
      "cache-control": "public, max-age=3600",
    },
  });
}
