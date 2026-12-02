import { randomUUID } from "node:crypto";
import { and, count, desc, eq, gte, isNull } from "drizzle-orm";
import { projectFiles, projects, users } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "@/lib/crm/activity";
import { isUuid } from "@/lib/crm/validation";
import type { Storage } from "@/lib/storage";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Client uploads per project per hour. */
export const CLIENT_UPLOAD_LIMIT = 20;

/**
 * Allowed file types, by extension. The stored content type comes from this
 * table, never from the browser, and every download is an attachment.
 */
export const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  txt: "text/plain",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
};
export const ACCEPT = Object.keys(FILE_TYPES)
  .map((ext) => `.${ext}`)
  .join(",");

/** The file's own name, without folders or control characters. */
export function cleanFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return cleaned.slice(-200) || "file";
}

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/** A Content-Disposition header that survives non-ASCII names (RFC 6266). */
export function attachmentHeader(name: string): string {
  const fallback = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export type Uploader = { kind: "studio"; userId: string } | { kind: "client" };

export type UploadResult =
  | { ok: true; fileId: string; name: string }
  | { ok: false; reason: "not_found" | "empty" | "too_large" | "type" | "rate_limited" };

export async function uploadProjectFile(
  db: AnyDb,
  storage: Storage,
  workspaceId: string,
  projectId: string,
  file: { name: string; bytes: Uint8Array },
  uploader: Uploader,
  now = new Date(),
): Promise<UploadResult> {
  if (!isUuid(projectId)) return { ok: false, reason: "not_found" };
  const [project] = await db
    .select({ id: projects.id, clientId: projects.clientId })
    .from(projects)
    .where(and(eq(projects.workspaceId, workspaceId), eq(projects.id, projectId)));
  if (!project) return { ok: false, reason: "not_found" };
  if (file.bytes.byteLength === 0) return { ok: false, reason: "empty" };
  if (file.bytes.byteLength > MAX_FILE_BYTES) return { ok: false, reason: "too_large" };
  const name = cleanFileName(file.name);
  const contentType = FILE_TYPES[fileExtension(name)];
  if (!contentType) return { ok: false, reason: "type" };
  const fromClient = uploader.kind === "client";
  if (fromClient) {
    const [recent] = await db
      .select({ n: count() })
      .from(projectFiles)
      .where(
        and(
          eq(projectFiles.workspaceId, workspaceId),
          eq(projectFiles.projectId, projectId),
          eq(projectFiles.fromClient, true),
          gte(projectFiles.createdAt, new Date(now.getTime() - 60 * 60_000)),
        ),
      );
    if ((recent?.n ?? 0) >= CLIENT_UPLOAD_LIMIT) return { ok: false, reason: "rate_limited" };
  }
  const id = randomUUID();
  // The key never contains the file's name.
  const storageKey = `${workspaceId}/projects/${projectId}/files/${id}`;
  await storage.put(storageKey, file.bytes, contentType);
  await db.insert(projectFiles).values({
    id,
    workspaceId,
    projectId,
    uploadedBy: uploader.kind === "studio" ? uploader.userId : null,
    fromClient,
    name,
    contentType,
    size: file.bytes.byteLength,
    storageKey,
    createdAt: now,
  });
  await recordActivity(db, workspaceId, {
    clientId: project.clientId,
    projectId,
    actorId: uploader.kind === "studio" ? uploader.userId : null,
    kind: "file_uploaded",
    data: { name, fromClient },
  });
  return { ok: true, fileId: id, name };
}

export async function listProjectFiles(db: AnyDb, workspaceId: string, projectId: string) {
  if (!isUuid(projectId)) return [];
  return db
    .select({
      id: projectFiles.id,
      name: projectFiles.name,
      size: projectFiles.size,
      fromClient: projectFiles.fromClient,
      uploaderName: users.name,
      createdAt: projectFiles.createdAt,
    })
    .from(projectFiles)
    .leftJoin(users, eq(users.id, projectFiles.uploadedBy))
    .where(
      and(
        eq(projectFiles.workspaceId, workspaceId),
        eq(projectFiles.projectId, projectId),
        isNull(projectFiles.deletedAt),
      ),
    )
    .orderBy(desc(projectFiles.createdAt))
    .limit(200);
}

export type ProjectFileItem = Awaited<ReturnType<typeof listProjectFiles>>[number];

/** A file and its bytes, if it belongs to the workspace (and project, when given). */
export async function readProjectFile(
  db: AnyDb,
  storage: Storage,
  workspaceId: string,
  fileId: string,
  projectId?: string,
) {
  if (!isUuid(fileId) || (projectId !== undefined && !isUuid(projectId))) return null;
  const conditions = [
    eq(projectFiles.workspaceId, workspaceId),
    eq(projectFiles.id, fileId),
    isNull(projectFiles.deletedAt),
  ];
  if (projectId) conditions.push(eq(projectFiles.projectId, projectId));
  const [file] = await db
    .select()
    .from(projectFiles)
    .where(and(...conditions));
  if (!file) return null;
  const bytes = await storage.get(file.storageKey);
  return bytes ? { file, bytes } : null;
}

/** Hides the file and deletes its bytes. Returns the project id, or null. */
export async function removeProjectFile(
  db: AnyDb,
  storage: Storage,
  workspaceId: string,
  fileId: string,
  now = new Date(),
) {
  if (!isUuid(fileId)) return null;
  const [file] = await db
    .update(projectFiles)
    .set({ deletedAt: now })
    .where(
      and(
        eq(projectFiles.workspaceId, workspaceId),
        eq(projectFiles.id, fileId),
        isNull(projectFiles.deletedAt),
      ),
    )
    .returning();
  if (!file) return null;
  try {
    await storage.delete(file.storageKey);
  } catch (error) {
    // The row is already hidden; a leftover object is harmless and private.
    console.error(
      "Could not delete a stored file:",
      error instanceof Error ? error.message : error,
    );
  }
  return file.projectId;
}

/** "2.4 MB", "820 KB". */
export function formatBytes(size: number): string {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(size / 1024))} KB`;
}

/** A download response: always an attachment, never cached, never sniffed. */
export function fileResponse(file: { name: string; contentType: string }, bytes: Uint8Array) {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": attachmentHeader(file.name),
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
