import type { AnyDb } from "@/db/types";
import type { Storage } from "@/lib/storage";
import { resolvePortalToken, type PortalAccess } from "./access";
import { getPortalProject } from "./data";
import { readProjectFile, uploadProjectFile, type UploadResult } from "./files";
import { postMessage, type PostResult } from "./messages";

/*
 * What a client can do through a portal token. Each call checks the token
 * again (so revoking or expiry takes effect at once) and that the project
 * belongs to the token's client. Pages, actions and downloads use these.
 */

type Denied = { ok: false; reason: "no_access" };

async function scope(
  db: AnyDb,
  token: string,
  projectId: string,
  now: Date,
): Promise<{ ok: true; access: PortalAccess } | Denied> {
  const lookup = await resolvePortalToken(db, token, now);
  if (lookup.status !== "ok") return { ok: false, reason: "no_access" };
  const project = await getPortalProject(db, lookup.access, projectId);
  if (!project) return { ok: false, reason: "no_access" };
  return { ok: true, access: lookup.access };
}

export async function clientPostMessage(
  db: AnyDb,
  token: string,
  projectId: string,
  body: string,
  now = new Date(),
): Promise<(PostResult & { access?: PortalAccess }) | Denied> {
  const scoped = await scope(db, token, projectId, now);
  if (!scoped.ok) return scoped;
  const result = await postMessage(
    db,
    scoped.access.workspaceId,
    projectId,
    { kind: "client" },
    body,
    now,
  );
  return { ...result, access: scoped.access };
}

export async function clientUpload(
  db: AnyDb,
  storage: Storage,
  token: string,
  projectId: string,
  file: { name: string; bytes: Uint8Array },
  now = new Date(),
): Promise<(UploadResult & { access?: PortalAccess }) | Denied> {
  const scoped = await scope(db, token, projectId, now);
  if (!scoped.ok) return scoped;
  const result = await uploadProjectFile(
    db,
    storage,
    scoped.access.workspaceId,
    projectId,
    file,
    { kind: "client" },
    now,
  );
  return { ...result, access: scoped.access };
}

/** A file on one of the client's projects, or null. */
export async function clientReadFile(
  db: AnyDb,
  storage: Storage,
  token: string,
  projectId: string,
  fileId: string,
  now = new Date(),
) {
  const scoped = await scope(db, token, projectId, now);
  if (!scoped.ok) return null;
  return readProjectFile(db, storage, scoped.access.workspaceId, fileId, projectId);
}
