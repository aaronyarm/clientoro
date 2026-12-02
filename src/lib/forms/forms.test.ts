import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { activityEvents, clients, notes, projects } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { createTestDb } from "@/test/db";
import { createClientRow, createProjectRow, createWorkspace } from "@/test/factories";
import { validateAnswers, visibleFields, type FormField } from "./fields";
import {
  addField,
  createForm,
  getForm,
  moveField,
  removeField,
  removeForm,
  sanitizeFields,
  submitLeadForm,
  SUBMISSION_LIMIT,
  updateField,
} from "./forms";
import { getRequest, sendQuestionnaire, submitQuestionnaire } from "./questionnaires";

let db: AnyDb;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

const field = (id: string, extra: Partial<FormField> = {}): FormField => ({
  id,
  type: "text",
  label: id,
  help: null,
  required: false,
  options: [],
  mapTo: null,
  showIf: null,
  ...extra,
});

describe("conditional fields", () => {
  const fields = [
    field("source1", { type: "select", options: ["Instagram", "Referral"], required: true }),
    field("referrer", { required: true, showIf: { fieldId: "source1", equals: "Referral" } }),
    field("thanks1", { showIf: { fieldId: "referrer", equals: "x" } }),
    field("extras1", { type: "checkboxes", options: ["Album", "Prints"] }),
    field("albumsz", { required: true, showIf: { fieldId: "extras1", equals: "Album" } }),
  ];

  it("hides a field until its condition is met", () => {
    expect(visibleFields(fields, {}).map((f) => f.id)).toEqual(["source1", "extras1"]);
    expect(visibleFields(fields, { source1: "Referral" }).map((f) => f.id)).toContain("referrer");
    expect(visibleFields(fields, { extras1: ["Prints", "Album"] }).map((f) => f.id)).toContain(
      "albumsz",
    );
  });

  it("never requires or stores a hidden field", () => {
    const result = validateAnswers(fields, { source1: "Instagram", referrer: "Sam" });
    expect(result).toEqual({ ok: true, answers: { source1: "Instagram" } });
    expect(validateAnswers(fields, { source1: "Referral" })).toEqual({
      ok: false,
      errors: { referrer: "This one is required." },
    });
  });

  it("checks types and choices", () => {
    const typed = [
      field("email01", { type: "email" }),
      field("date001", { type: "date" }),
      field("pick001", { type: "select", options: ["A"] }),
      field("many001", { type: "checkboxes", options: ["A", "B"] }),
    ];
    const result = validateAnswers(typed, {
      email01: "nope",
      date001: "2027-02-30",
      pick001: "Z",
      many001: ["A", "C"],
    });
    expect(result.ok).toBe(false);
    expect(Object.keys(!result.ok ? result.errors : {})).toHaveLength(4);
  });

  it("drops conditions that point at a later or removed field", () => {
    const clean = sanitizeFields("questionnaire", [
      field("cond001", { showIf: { fieldId: "src0001", equals: "A" } }),
      field("src0001", { type: "select", options: ["A"] }),
      field("gone001", { showIf: { fieldId: "nothere", equals: "A" } }),
    ]);
    expect(clean.every((f) => f.showIf === null)).toBe(true);
  });
});

describe("lead forms", () => {
  it("creates a client and an inquiry in the form's workspace", async () => {
    const { workspace } = await createWorkspace(db);
    const other = await createWorkspace(db);
    const form = await createForm(db, workspace.id, "lead");
    await createForm(db, other.workspace.id, "lead");
    const fields = (await getForm(db, workspace.id, form.id))!.fields;
    const byMap = (m: string) => fields.find((f) => f.mapTo === m)!.id;
    await addField(db, workspace.id, form.id, {
      type: "select",
      label: "How did you hear about us?",
      help: null,
      required: false,
      options: ["Instagram", "Referral"],
      showIf: null,
    });

    const result = await submitLeadForm(
      db,
      form.token,
      {
        [byMap("name")]: "Harriet Vale",
        [byMap("email")]: "Harriet@Example.com",
        [byMap("eventDate")]: "2027-09-18",
        [byMap("message")]: "Boathouse wedding, about 80 guests.",
        [(await getForm(db, workspace.id, form.id))!.fields.at(-1)!.id]: "Referral",
      },
      { ip: "203.0.113.9" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.workspaceId).toBe(workspace.id);
    const [project] = await db.select().from(projects).where(eq(projects.id, result.projectId));
    expect(project).toMatchObject({
      workspaceId: workspace.id,
      stage: "inquiry",
      eventDate: "2027-09-18",
      title: "Inquiry from Harriet Vale",
    });
    const [client] = await db.select().from(clients).where(eq(clients.id, result.clientId));
    expect(client).toMatchObject({ workspaceId: workspace.id, email: "harriet@example.com" });
    const [note] = await db.select().from(notes).where(eq(notes.projectId, result.projectId));
    expect(note!.body).toContain("Boathouse wedding");
    expect(note!.source).toBe("Inquiry form");
    expect(note!.body).toContain("How did you hear about us?\nReferral");
    const kinds = await db
      .select({ kind: activityEvents.kind })
      .from(activityEvents)
      .where(eq(activityEvents.projectId, result.projectId));
    expect(kinds.map((k) => k.kind)).toContain("form_submitted");
    // Nothing landed in the other workspace.
    const otherProjects = await db
      .select()
      .from(projects)
      .where(eq(projects.workspaceId, other.workspace.id));
    expect(otherProjects).toHaveLength(0);

    // The same person again keeps one client and gets a second project.
    const again = await submitLeadForm(
      db,
      form.token,
      { [byMap("name")]: "Harriet V", [byMap("email")]: "harriet@example.com" },
      { ip: "203.0.113.10" },
    );
    expect(again.ok && again.clientId).toBe(result.clientId);
  });

  it("rejects missing required answers, unknown tokens and floods", async () => {
    const { workspace } = await createWorkspace(db);
    const form = await createForm(db, workspace.id, "lead");
    const fields = (await getForm(db, workspace.id, form.id))!.fields;
    const nameId = fields.find((f) => f.mapTo === "name")!.id;
    const emailId = fields.find((f) => f.mapTo === "email")!.id;
    expect(await submitLeadForm(db, form.token, {}, { ip: "198.51.100.99" })).toMatchObject({
      ok: false,
      reason: "invalid",
    });
    expect(await submitLeadForm(db, "x".repeat(32), {}, { ip: "198.51.100.99" })).toEqual({
      ok: false,
      reason: "not_found",
    });
    const answers = { [nameId]: "Flood", [emailId]: "flood@example.com" };
    for (let i = 0; i < SUBMISSION_LIMIT; i++) {
      expect((await submitLeadForm(db, form.token, answers, { ip: "198.51.100.1" })).ok).toBe(true);
    }
    expect(await submitLeadForm(db, form.token, answers, { ip: "198.51.100.1" })).toEqual({
      ok: false,
      reason: "rate_limited",
    });
    // Archived forms stop taking submissions.
    expect(await removeForm(db, workspace.id, form.id)).toBe("archived");
    expect(await submitLeadForm(db, form.token, answers, { ip: "198.51.100.2" })).toMatchObject({
      reason: "not_found",
    });
  });

  it("keeps name and email on every lead form", async () => {
    const { workspace } = await createWorkspace(db);
    const form = await createForm(db, workspace.id, "lead");
    const fields = (await getForm(db, workspace.id, form.id))!.fields;
    const email = fields.find((f) => f.mapTo === "email")!;
    expect(await removeField(db, workspace.id, form.id, email.id)).toMatchObject({ ok: false });
    await updateField(db, workspace.id, form.id, email.id, {
      type: "text",
      label: "Your email",
      help: null,
      required: false,
      options: [],
      showIf: null,
    });
    const after = (await getForm(db, workspace.id, form.id))!.fields.find(
      (f) => f.id === email.id,
    )!;
    expect(after).toMatchObject({ type: "email", required: true, label: "Your email" });
    await moveField(db, workspace.id, form.id, email.id, "up");
    expect((await getForm(db, workspace.id, form.id))!.fields[0]!.id).toBe(email.id);
    // Another workspace can't touch it.
    const other = await createWorkspace(db);
    expect(await removeField(db, other.workspace.id, form.id, fields[2]!.id)).toMatchObject({
      ok: false,
    });
  });
});

describe("mapped questions", () => {
  it("stops filling the event date once that question isn't a date", async () => {
    const { workspace } = await createWorkspace(db);
    const form = await createForm(db, workspace.id, "lead");
    const fields = (await getForm(db, workspace.id, form.id))!.fields;
    const date = fields.find((f) => f.mapTo === "eventDate")!;
    await updateField(db, workspace.id, form.id, date.id, {
      type: "text",
      label: "When is it?",
      help: null,
      required: false,
      options: [],
      showIf: null,
    });
    const after = (await getForm(db, workspace.id, form.id))!.fields;
    expect(after.find((f) => f.id === date.id)!.mapTo).toBeNull();
    const result = await submitLeadForm(
      db,
      form.token,
      {
        [fields.find((f) => f.mapTo === "name")!.id]: "Ada Quill",
        [fields.find((f) => f.mapTo === "email")!.id]: "ada@example.com",
        [date.id]: "next June",
      },
      { ip: "203.0.113.50" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [project] = await db.select().from(projects).where(eq(projects.id, result.projectId));
    expect(project!.eventDate).toBeNull();
    const [note] = await db.select().from(notes).where(eq(notes.projectId, result.projectId));
    expect(note!.body).toContain("When is it?\nnext June");
  });
});

describe("questionnaires", () => {
  it("sends a frozen copy, takes answers once, and records both", async () => {
    const { workspace, user } = await createWorkspace(db);
    const client = await createClientRow(db, workspace.id);
    const project = await createProjectRow(db, workspace.id, client.id);
    const form = await createForm(db, workspace.id, "questionnaire");
    await addField(db, workspace.id, form.id, {
      type: "select",
      label: "Second shooter?",
      help: null,
      required: true,
      options: ["Yes", "No"],
      showIf: null,
    });
    const sent = await sendQuestionnaire(db, workspace.id, user.id, project.id, form.id);
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    const fields = sent.request.fields;
    // Later edits to the form don't change the sent copy.
    await removeField(db, workspace.id, form.id, fields.at(-1)!.id);

    const answers = { [fields[0]!.id]: "Sam at the door", [fields.at(-1)!.id]: "Yes" };
    const result = await submitQuestionnaire(db, sent.request.token, answers);
    expect(result.ok).toBe(true);
    expect(await submitQuestionnaire(db, sent.request.token, answers)).toEqual({
      ok: false,
      reason: "already_completed",
    });
    const detail = (await getRequest(db, workspace.id, sent.request.id))!;
    expect(detail.request.status).toBe("completed");
    expect(detail.answers).toEqual(answers);
    const other = await createWorkspace(db);
    expect(await getRequest(db, other.workspace.id, sent.request.id)).toBeNull();
    expect(
      await sendQuestionnaire(db, other.workspace.id, null, project.id, form.id),
    ).toMatchObject({ ok: false });
    const kinds = await db
      .select({ kind: activityEvents.kind })
      .from(activityEvents)
      .where(
        and(eq(activityEvents.workspaceId, workspace.id), eq(activityEvents.projectId, project.id)),
      );
    expect(kinds.map((k) => k.kind)).toEqual(
      expect.arrayContaining(["questionnaire_sent", "questionnaire_completed"]),
    );
  });
});
