import { getDb } from "@/db/client";
import { exportWorkspace } from "@/lib/export/workspace-export";
import { requireStudioContext } from "@/lib/session";
import { getStorage } from "@/lib/storage/server";

export async function POST(request: Request) {
  const { user, workspace, role } = await requireStudioContext();
  // Same-origin form posts only. Compare with the Host the browser used (a
  // proxy passes it as x-forwarded-host), not the server's own address.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin && host && new URL(origin).host !== host) {
    return new Response("Forbidden", { status: 403 });
  }
  if (role !== "owner") return new Response("Only the studio owner can export.", { status: 403 });
  const result = await exportWorkspace(getDb(), getStorage(), workspace.id, { actorId: user.id });
  return new Response(result.zip as Uint8Array<ArrayBuffer>, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${result.fileName}"`,
      "cache-control": "no-store",
    },
  });
}
