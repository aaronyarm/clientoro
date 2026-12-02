import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { portalLinks, projects } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { memoryStorage } from "@/lib/storage";
import { createTestDb } from "@/test/db";
import { createClientRow, createProjectRow, createWorkspace } from "@/test/factories";
import {
  issuePortalLink,
  LINK_LIMIT,
  PORTAL_LINK_DAYS,
  portalIsOn,
  portalSummary,
  requestFreshLink,
  resolvePortalToken,
  revokePortalAccess,
  type PortalAccess,
} from "./access";
import { getPortalProject, listPortalProjects } from "./data";
import {
  attachmentHeader,
  CLIENT_UPLOAD_LIMIT,
  cleanFileName,
  listProjectFiles,
  MAX_FILE_BYTES,
  readProjectFile,
  removeProjectFile,
  uploadProjectFile,
} from "./files";
import { CLIENT_MESSAGE_LIMIT, listMessages, postMessage } from "./messages";
import { clientPostMessage, clientReadFile, clientUpload } from "./scoped";

let db: AnyDb;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

const DAY = 24 * 60 * 60_000;
const bytes = (n: number) => new Uint8Array(n).fill(7);

/** A studio with two clients, each with a project, and a portal link for the first. */
async function setup() {
  const { workspace, user } = await createWorkspace(db);
  const client = await createClientRow(db, workspace.id);
  const other = await createClientRow(db, workspace.id);
  const project = await createProjectRow(db, workspace.id, client.id);
  const otherProject = await createProjectRow(db, workspace.id, other.id);
  const issued = await issuePortalLink(db, workspace.id, client.id, { actorId: user.id });
  if (!issued.ok) throw new Error("no link");
  return { workspace, user, client, other, project, otherProject, token: issued.token };
}

async function accessFor(token: string, now = new Date()): Promise<PortalAccess> {
  const lookup = await resolvePortalToken(db, token, now);
  if (lookup.status !== "ok") throw new Error(lookup.status);
  return lookup.access;
}

describe("portal links", () => {
  it("only opens the client's own projects", async () => {
    const { client, project, otherProject, token } = await setup();
    const foreign = await setup();
    const access = await accessFor(token);
    expect(access.clientId).toBe(client.id);
    expect((await listPortalProjects(db, access)).map((p) => p.id)).toEqual([project.id]);
    expect(await getPortalProject(db, access, project.id)).not.toBeNull();
    // Another client in the same studio.
    expect(await getPortalProject(db, access, otherProject.id)).toBeNull();
    // Another studio's project.
    expect(await getPortalProject(db, access, foreign.project.id)).toBeNull();
    expect(await getPortalProject(db, access, "not-a-uuid")).toBeNull();
    // Archived projects are hidden and don't open by URL.
    await db.update(projects).set({ stage: "archived" }).where(eq(projects.id, project.id));
    expect(await listPortalProjects(db, access)).toEqual([]);
    expect(await getPortalProject(db, access, project.id)).toBeNull();
  });

  it("stores only a hash and rejects malformed or unknown tokens", async () => {
    const { token } = await setup();
    const rows = await db.select().from(portalLinks);
    expect(rows.some((r) => r.tokenHash === token)).toBe(false);
    expect(await resolvePortalToken(db, "short")).toEqual({ status: "invalid" });
    expect(await resolvePortalToken(db, "x".repeat(32))).toEqual({ status: "invalid" });
  });

  it("expires, and an expired link can send a fresh one to the email on file", async () => {
    const { token } = await setup();
    const later = new Date(Date.now() + (PORTAL_LINK_DAYS + 1) * DAY);
    expect((await resolvePortalToken(db, token, later)).status).toBe("expired");
    const fresh = await requestFreshLink(db, token, later);
    expect(fresh.ok).toBe(true);
    if (!fresh.ok) return;
    expect((await resolvePortalToken(db, fresh.token, later)).status).toBe("ok");
    // A link that hasn't expired doesn't send another.
    expect(await requestFreshLink(db, fresh.token, later)).toEqual({
      ok: false,
      reason: "not_expired",
    });
  });

  it("revoking turns off every link, expired ones included, with no way back", async () => {
    const { workspace, user, client, token } = await setup();
    const second = await issuePortalLink(db, workspace.id, client.id, { actorId: user.id });
    if (!second.ok) throw new Error("no link");
    expect(await portalIsOn(db, workspace.id, client.id)).toBe(true);
    expect(await revokePortalAccess(db, workspace.id, user.id, client.id)).toBe(2);
    expect(await portalIsOn(db, workspace.id, client.id)).toBe(false);
    expect((await resolvePortalToken(db, token)).status).toBe("revoked");
    expect((await resolvePortalToken(db, second.token)).status).toBe("revoked");
    const later = new Date(Date.now() + (PORTAL_LINK_DAYS + 1) * DAY);
    expect(await requestFreshLink(db, token, later)).toEqual({ ok: false, reason: "revoked" });
  });

  it("limits new links per client, but not links inside notification emails", async () => {
    const { workspace, client } = await setup();
    // A busy thread first: links in message emails don't use up the budget or show as links.
    for (let i = 0; i < LINK_LIMIT + 2; i++) {
      expect((await issuePortalLink(db, workspace.id, client.id, { enforceLimit: false })).ok).toBe(
        true,
      );
    }
    expect((await portalSummary(db, workspace.id, client.id)).active).toBe(1);
    for (let i = 1; i < LINK_LIMIT; i++) {
      expect((await issuePortalLink(db, workspace.id, client.id)).ok).toBe(true);
    }
    expect(await issuePortalLink(db, workspace.id, client.id)).toEqual({
      ok: false,
      reason: "rate_limited",
    });
    expect((await issuePortalLink(db, workspace.id, client.id, { enforceLimit: false })).ok).toBe(
      true,
    );
    const foreign = await createWorkspace(db);
    expect(await issuePortalLink(db, foreign.workspace.id, client.id)).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});

describe("portal actions check the token every time", () => {
  it("refuses revoked, expired and other clients' projects", async () => {
    const storage = memoryStorage();
    const { workspace, user, client, project, otherProject, token } = await setup();
    const foreign = await setup();
    const file = { name: "plan.pdf", bytes: bytes(10) };

    const posted = await clientPostMessage(db, token, project.id, "Hello");
    expect(posted.ok).toBe(true);
    const uploaded = await clientUpload(db, storage, token, project.id, file);
    expect(uploaded.ok).toBe(true);
    const fileId = uploaded.ok ? uploaded.fileId : "";
    expect(await clientReadFile(db, storage, token, project.id, fileId)).not.toBeNull();

    for (const projectId of [otherProject.id, foreign.project.id]) {
      expect(await clientPostMessage(db, token, projectId, "Hi")).toEqual({
        ok: false,
        reason: "no_access",
      });
      expect(await clientUpload(db, storage, token, projectId, file)).toEqual({
        ok: false,
        reason: "no_access",
      });
      expect(await clientReadFile(db, storage, token, projectId, fileId)).toBeNull();
    }
    // Someone else's link can't read this client's file.
    expect(await clientReadFile(db, storage, foreign.token, project.id, fileId)).toBeNull();

    const later = new Date(Date.now() + (PORTAL_LINK_DAYS + 1) * DAY);
    expect((await clientPostMessage(db, token, project.id, "Hi", later)).ok).toBe(false);
    expect((await clientUpload(db, storage, token, project.id, file, later)).ok).toBe(false);
    expect(await clientReadFile(db, storage, token, project.id, fileId, later)).toBeNull();

    await revokePortalAccess(db, workspace.id, user.id, client.id);
    expect((await clientPostMessage(db, token, project.id, "Hi")).ok).toBe(false);
    expect((await clientUpload(db, storage, token, project.id, file)).ok).toBe(false);
    expect(await clientReadFile(db, storage, token, project.id, fileId)).toBeNull();
  });
});

describe("project files", () => {
  it("checks size and type, keeps names out of storage keys, and deletes bytes", async () => {
    const storage = memoryStorage();
    const { workspace, user, project } = await setup();
    const studio = { kind: "studio", userId: user.id } as const;
    const put = (name: string, size = 10) =>
      uploadProjectFile(
        db,
        storage,
        workspace.id,
        project.id,
        { name, bytes: bytes(size) },
        studio,
      );

    expect(await put("empty.pdf", 0)).toEqual({ ok: false, reason: "empty" });
    expect(await put("big.pdf", MAX_FILE_BYTES + 1)).toEqual({ ok: false, reason: "too_large" });
    for (const name of ["page.html", "logo.svg", "run.exe", "noextension"]) {
      expect(await put(name)).toEqual({ ok: false, reason: "type" });
    }
    const ok = await put("C:\\Users\\me\\חוזה חתום.PDF", MAX_FILE_BYTES);
    expect(ok).toMatchObject({ ok: true, name: "חוזה חתום.PDF" });
    if (!ok.ok) return;
    const read = await readProjectFile(db, storage, workspace.id, ok.fileId);
    expect(read!.file.contentType).toBe("application/pdf");
    expect(read!.file.storageKey).not.toContain("חוזה");
    expect(read!.bytes.byteLength).toBe(MAX_FILE_BYTES);

    const foreign = await createWorkspace(db);
    expect(await readProjectFile(db, storage, foreign.workspace.id, ok.fileId)).toBeNull();

    expect(await removeProjectFile(db, storage, workspace.id, ok.fileId)).toBe(project.id);
    expect(storage.objects.has(read!.file.storageKey)).toBe(false);
    expect(await listProjectFiles(db, workspace.id, project.id)).toEqual([]);
  });

  it("limits client uploads per hour", async () => {
    const storage = memoryStorage();
    const { workspace, project } = await setup();
    const upload = () =>
      uploadProjectFile(
        db,
        storage,
        workspace.id,
        project.id,
        { name: "photo.jpg", bytes: bytes(5) },
        { kind: "client" },
      );
    for (let i = 0; i < CLIENT_UPLOAD_LIMIT; i++) expect((await upload()).ok).toBe(true);
    expect(await upload()).toEqual({ ok: false, reason: "rate_limited" });
  });

  it("writes safe download headers for any name", () => {
    expect(cleanFileName("../../etc/passwd")).toBe("passwd");
    expect(cleanFileName("a\u0000b.pdf")).toBe("ab.pdf");
    expect(attachmentHeader('ש"ם.pdf')).toBe(
      `attachment; filename="___.pdf"; filename*=UTF-8''${encodeURIComponent('ש"ם.pdf')}`,
    );
  });
});

describe("messages", () => {
  it("keeps the thread, checks length and limits the client", async () => {
    const { workspace, user, project } = await setup();
    const studio = { kind: "studio", userId: user.id } as const;
    expect((await postMessage(db, workspace.id, project.id, studio, "Welcome!")).ok).toBe(true);
    expect(await postMessage(db, workspace.id, project.id, studio, "   ")).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(await postMessage(db, workspace.id, project.id, studio, "x".repeat(5001))).toEqual({
      ok: false,
      reason: "too_long",
    });
    for (let i = 0; i < CLIENT_MESSAGE_LIMIT; i++) {
      expect(
        (await postMessage(db, workspace.id, project.id, { kind: "client" }, `m${i}`)).ok,
      ).toBe(true);
    }
    expect(await postMessage(db, workspace.id, project.id, { kind: "client" }, "more")).toEqual({
      ok: false,
      reason: "rate_limited",
    });
    // The studio is never limited.
    expect((await postMessage(db, workspace.id, project.id, studio, "Got it")).ok).toBe(true);
    const thread = await listMessages(db, workspace.id, project.id);
    expect(thread[0]).toMatchObject({ body: "Welcome!", fromClient: false, authorName: user.name });
    expect(thread).toHaveLength(CLIENT_MESSAGE_LIMIT + 2);

    const foreign = await createWorkspace(db);
    expect(await postMessage(db, foreign.workspace.id, project.id, studio, "Hi")).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});
