import { getDb } from "@/db/client";
import { getContractByToken, readSignedPdf } from "@/lib/docs/contracts";
import { pdfResponse } from "@/lib/pdf/response";
import { getStorage } from "@/lib/storage/server";

/** The client downloads their signed copy with the same private link. */
export async function GET(_: Request, ctx: RouteContext<"/p/contract/[token]/pdf">) {
  const { token } = await ctx.params;
  const data = await getContractByToken(getDb(), token);
  if (!data) return new Response("Not found", { status: 404 });
  const pdf = await readSignedPdf(getStorage(), data.contract);
  if (!pdf) return new Response("Not found", { status: 404 });
  return pdfResponse(pdf, data.contract);
}
