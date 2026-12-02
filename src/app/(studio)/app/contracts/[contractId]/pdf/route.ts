import { getDb } from "@/db/client";
import { getContract, readSignedPdf } from "@/lib/docs/contracts";
import { requireStudioContext } from "@/lib/session";
import { getStorage } from "@/lib/storage/server";
import { pdfResponse } from "@/lib/pdf/response";

export async function GET(_: Request, ctx: RouteContext<"/app/contracts/[contractId]/pdf">) {
  const { workspace } = await requireStudioContext();
  const { contractId } = await ctx.params;
  const detail = await getContract(getDb(), workspace.id, contractId);
  if (!detail) return new Response("Not found", { status: 404 });
  const pdf = await readSignedPdf(getStorage(), detail.contract);
  if (!pdf) return new Response("Not found", { status: 404 });
  return pdfResponse(pdf, detail.contract);
}
