import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clients, notes, projects } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { createTestDb } from "@/test/db";
import { createClientRow, createProjectRow, createWorkspace } from "@/test/factories";
import { listActivity } from "./activity";
import { createClient, deleteClient, getClient, listClients, updateClient } from "./clients";
import { addNote, deleteNote, listNotes } from "./notes";
import {
  countProjectsByStage,
  createInquiry,
  createProject,
  getProject,
  listProjects,
  moveProjectStage,
  updateProject,
} from "./projects";
import { clientInputSchema, projectInputSchema } from "./validation";

let db: AnyDb;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(async () => {
  await close();
});

const clientInput = (input: Record<string, string>) => clientInputSchema.parse(input);
const projectInput = (input: Record<string, string>) => projectInputSchema.parse(input);

describe("inquiry to proposal", () => {
  it("creates client, project and note, then moves to proposal with a full timeline", async () => {
    const { workspace, user } = await createWorkspace(db);
    const { client, project } = await createInquiry(db, workspace.id, user.id, {
      clientName: "Harriet Vale",
      email: "harriet@example.com",
      phone: null,
      title: "Vale wedding",
      eventDate: "2027-09-18",
      message: "We love your work. Are you free in September?",
    });
    expect(project.stage).toBe("inquiry");
    expect(project.clientId).toBe(client.id);

    const moved = await moveProjectStage(db, workspace.id, user.id, project.id, "proposal");
    expect(moved.ok).toBe(true);
    expect((await getProject(db, workspace.id, project.id))?.project.stage).toBe("proposal");

    const timeline = await listActivity(db, workspace.id, { clientId: client.id });
    expect(timeline.map((e) => e.kind)).toEqual([
      "stage_changed",
      "note_added",
      "project_created",
      "client_created",
    ]);
    expect(timeline[0]!.data).toEqual({ from: "inquiry", to: "proposal" });
    expect(timeline[0]!.actorName).toBe(user.name);

    const projectNotes = await listNotes(db, workspace.id, { projectId: project.id });
    expect(projectNotes).toHaveLength(1);
    expect(projectNotes[0]!.body).toContain("September");
  });

  it("refuses a move to the same stage", async () => {
    const { workspace, user } = await createWorkspace(db);
    const client = await createClientRow(db, workspace.id);
    const project = await createProjectRow(db, workspace.id, client.id);
    expect(await moveProjectStage(db, workspace.id, user.id, project.id, "inquiry")).toEqual({
      ok: false,
      reason: "same_stage",
    });
  });
});

describe("clients", () => {
  it("creates, updates and lists clients with project counts", async () => {
    const { workspace, user } = await createWorkspace(db);
    const client = await createClient(
      db,
      workspace.id,
      user.id,
      clientInput({ name: "Milo Penrose", email: "milo@example.com" }),
    );
    await createProjectRow(db, workspace.id, client.id);
    await createProjectRow(db, workspace.id, client.id);
    const updated = await updateClient(
      db,
      workspace.id,
      user.id,
      client.id,
      clientInput({ name: "Milo Penrose", email: "milo@example.com", phone: "+44 20 7946 0000" }),
    );
    expect(updated?.phone).toBe("+44 20 7946 0000");
    const list = await listClients(db, workspace.id);
    expect(list).toEqual([expect.objectContaining({ id: client.id, projectCount: 2 })]);
  });

  it("deletes a client without projects but keeps one with projects", async () => {
    const { workspace } = await createWorkspace(db);
    const lonely = await createClientRow(db, workspace.id);
    const busy = await createClientRow(db, workspace.id);
    await createProjectRow(db, workspace.id, busy.id);
    expect(await deleteClient(db, workspace.id, lonely.id)).toBe("deleted");
    expect(await deleteClient(db, workspace.id, busy.id)).toBe("has_projects");
    expect(await getClient(db, workspace.id, busy.id)).not.toBeNull();
  });

  it("treats malformed ids as not found instead of throwing", async () => {
    const { workspace } = await createWorkspace(db);
    expect(await getClient(db, workspace.id, "not-a-uuid")).toBeNull();
    expect(await getProject(db, workspace.id, "1; drop table clients")).toBeNull();
    expect(await deleteClient(db, workspace.id, "")).toBe("not_found");
  });
});

describe("search", () => {
  it("matches name or email, case-insensitive, and treats wildcards literally", async () => {
    const { workspace } = await createWorkspace(db);
    await createClientRow(db, workspace.id, { name: "Beatrix Holloway", email: "bea@example.com" });
    await createClientRow(db, workspace.id, { name: "Owen Ashby", email: "owen@studio.test" });
    await createClientRow(db, workspace.id, { name: "100% Events Ltd", email: null });
    await createClientRow(db, workspace.id, { name: "1000 Lakes Co", email: null });

    const names = async (query: string) =>
      (await listClients(db, workspace.id, { query })).map((c) => c.name);
    expect(await names("holloway")).toEqual(["Beatrix Holloway"]);
    expect(await names("STUDIO.TEST")).toEqual(["Owen Ashby"]);
    expect(await names("100%")).toEqual(["100% Events Ltd"]);
    expect(await names("_")).toEqual([]);
    expect(await names("nobody")).toEqual([]);
  });

  it("answers in under 200 ms on a few hundred clients", async () => {
    const { workspace } = await createWorkspace(db);
    const rows = Array.from({ length: 500 }, (_, i) => ({
      workspaceId: workspace.id,
      name: `Sample Client ${i}`,
      email: `sample${i}@example.com`,
    }));
    await db.insert(clients).values(rows);
    await createClientRow(db, workspace.id, { name: "Quincy Larkspur", email: "q@example.com" });

    await listClients(db, workspace.id, { query: "warm-up" });
    const started = performance.now();
    const found = await listClients(db, workspace.id, { query: "larkspur" });
    const elapsed = performance.now() - started;
    expect(found.map((c) => c.name)).toEqual(["Quincy Larkspur"]);
    expect(elapsed).toBeLessThan(200);
  });
});

describe("workspace isolation", () => {
  it("never shows, changes or links another workspace's records", async () => {
    const a = await createWorkspace(db);
    const b = await createWorkspace(db);
    const aClient = await createClientRow(db, a.workspace.id, {
      name: "Private Person",
      email: "private@example.com",
    });
    const aProject = await createProjectRow(db, a.workspace.id, aClient.id);
    const aNote = await addNote(db, a.workspace.id, a.user.id, { clientId: aClient.id }, "secret");
    expect(aNote).not.toBeNull();

    const bId = b.workspace.id;
    const bUser = b.user.id;

    // Reads
    expect(await listClients(db, bId)).toEqual([]);
    expect(await listClients(db, bId, { query: "private" })).toEqual([]);
    expect(await getClient(db, bId, aClient.id)).toBeNull();
    expect(await listProjects(db, bId)).toEqual([]);
    expect(await listProjects(db, bId, { clientId: aClient.id })).toEqual([]);
    expect(await getProject(db, bId, aProject.id)).toBeNull();
    expect(await listNotes(db, bId, { clientId: aClient.id })).toEqual([]);
    expect(await listActivity(db, bId, { clientId: aClient.id })).toEqual([]);
    expect(Object.values(await countProjectsByStage(db, bId)).every((n) => n === 0)).toBe(true);

    // Writes
    expect(
      await updateClient(db, bId, bUser, aClient.id, clientInput({ name: "Hijacked" })),
    ).toBeNull();
    expect(await deleteClient(db, bId, aClient.id)).toBe("not_found");
    expect(
      await updateProject(db, bId, bUser, aProject.id, {
        title: "Hijacked",
        eventDate: null,
        status: "active",
      }),
    ).toBeNull();
    expect(await moveProjectStage(db, bId, bUser, aProject.id, "booked")).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(
      await createProject(db, bId, bUser, aClient.id, projectInput({ title: "x" })),
    ).toBeNull();
    expect(await addNote(db, bId, bUser, { clientId: aClient.id }, "x")).toBeNull();
    expect(await deleteNote(db, bId, aNote!.id)).toBe(false);

    // A's data is unchanged.
    const stillA = await getProject(db, a.workspace.id, aProject.id);
    expect(stillA?.client.name).toBe("Private Person");
    expect(stillA?.project.stage).toBe("inquiry");
    expect(await listNotes(db, a.workspace.id, { clientId: aClient.id })).toHaveLength(1);
  });

  it("rejects cross-workspace links at the database level", async () => {
    const a = await createWorkspace(db);
    const b = await createWorkspace(db);
    const aClient = await createClientRow(db, a.workspace.id);
    const bClient = await createClientRow(db, b.workspace.id);
    const aProject = await createProjectRow(db, a.workspace.id, aClient.id);

    await expect(
      db.insert(projects).values({ workspaceId: b.workspace.id, clientId: aClient.id, title: "x" }),
    ).rejects.toThrow();
    await expect(
      db.insert(notes).values({
        workspaceId: b.workspace.id,
        clientId: bClient.id,
        projectId: aProject.id,
        body: "x",
      }),
    ).rejects.toThrow();
  });

  it("refuses a note that names a project of a different client", async () => {
    const { workspace, user } = await createWorkspace(db);
    const one = await createClientRow(db, workspace.id);
    const two = await createClientRow(db, workspace.id);
    const twosProject = await createProjectRow(db, workspace.id, two.id);
    expect(
      await addNote(
        db,
        workspace.id,
        user.id,
        { clientId: one.id, projectId: twosProject.id },
        "x",
      ),
    ).toBeNull();
  });
});
