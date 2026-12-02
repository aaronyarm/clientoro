import { getDb } from "@/db/client";
import { readImportDocumentFile } from "@/lib/import/documents";
import { fileResponse } from "@/lib/portal/files";
import { requireStudioContext } from "@/lib/session";
import { getStorage } from "@/lib/storage/server";

/** Studio-only download of an imported PDF. Never reachable from the client portal. */
export async function GET(_: Request, ctx: RouteContext<"/app/import/files/[documentId]">) {
  const { workspace } = await requireStudioContext();
  const { documentId } = await ctx.params;
  const file = await readImportDocumentFile(getDb(), getStorage(), workspace.id, documentId);
  if (!file) return new Response("Not found", { status: 404 });
  return fileResponse({ name: file.doc.name, contentType: "application/pdf" }, file.bytes);
}
