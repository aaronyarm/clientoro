import { getDb } from "@/db/client";
import { fileResponse } from "@/lib/portal/files";
import { clientReadFile } from "@/lib/portal/scoped";
import { getStorage } from "@/lib/storage/server";

/** The client downloads a project file; the token and the project are checked every time. */
export async function GET(
  _: Request,
  ctx: RouteContext<"/p/[token]/projects/[projectId]/files/[fileId]">,
) {
  const { token, projectId, fileId } = await ctx.params;
  const found = await clientReadFile(getDb(), getStorage(), token, projectId, fileId);
  if (!found) return new Response("Not found", { status: 404 });
  return fileResponse(found.file, found.bytes);
}
