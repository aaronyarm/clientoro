import { getDb } from "@/db/client";
import { fileResponse, readProjectFile } from "@/lib/portal/files";
import { requireStudioContext } from "@/lib/session";
import { getStorage } from "@/lib/storage/server";

export async function GET(_: Request, ctx: RouteContext<"/app/files/[fileId]">) {
  const { workspace } = await requireStudioContext();
  const { fileId } = await ctx.params;
  const found = await readProjectFile(getDb(), getStorage(), workspace.id, fileId);
  if (!found) return new Response("Not found", { status: 404 });
  return fileResponse(found.file, found.bytes);
}
