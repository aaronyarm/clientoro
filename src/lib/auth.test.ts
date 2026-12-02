import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { workspaceMembers, workspaces } from "@/db/schema";
import { createTestDb } from "@/test/db";
import { createAuth } from "./auth-config";
import type { Deployment } from "./deployment";

const closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  while (closers.length) await closers.pop()!();
});

async function setup(deployment: Deployment, allowSignup = false) {
  const { db, close } = await createTestDb();
  closers.push(close);
  const auth = createAuth({
    db,
    baseURL: "http://localhost:3000",
    secret: randomBytes(32).toString("hex"),
    deployment,
    allowSignup,
    production: false,
  });
  return { db, auth };
}

const signUp = (auth: Awaited<ReturnType<typeof setup>>["auth"], email: string) =>
  auth.api.signUpEmail({
    body: { name: "Rowan Vale", email, password: "correct-horse-battery" },
  });

describe("sign-up", () => {
  it("creates a workspace and owner membership for the first user", async () => {
    const { db, auth } = await setup("self_host");
    const result = await signUp(auth, "owner@example.com");

    const members = await db
      .select()
      .from(workspaceMembers)
      .where(eq(workspaceMembers.userId, result.user.id));
    expect(members).toHaveLength(1);
    expect(members[0].role).toBe("owner");

    const [ws] = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, members[0].workspaceId));
    expect(ws.name).toBe("Rowan's studio");
    expect(ws.plan).toBe("self_host");
  });

  it("lets the new user sign in with the same password", async () => {
    const { auth } = await setup("self_host");
    await signUp(auth, "owner@example.com");
    const res = await auth.api.signInEmail({
      body: { email: "owner@example.com", password: "correct-horse-battery" },
    });
    expect(res.user.email).toBe("owner@example.com");
  });

  it("closes sign-up after the first user on self-host", async () => {
    const { db, auth } = await setup("self_host");
    await signUp(auth, "owner@example.com");
    await expect(signUp(auth, "second@example.com")).rejects.toThrow(/closed/i);
    expect(await db.select().from(workspaces)).toHaveLength(1);
  });

  it("gives each self-host user their own workspace when ALLOW_SIGNUP is on", async () => {
    const { db, auth } = await setup("self_host", true);
    await signUp(auth, "owner@example.com");
    await signUp(auth, "second@example.com");
    expect(await db.select().from(workspaces)).toHaveLength(2);
  });

  it("never joins a cloud sign-up to someone else's workspace", async () => {
    const { db, auth } = await setup("cloud");
    const a = await signUp(auth, "a@example.com");
    const b = await signUp(auth, "b@example.com");
    const rows = await db.select().from(workspaceMembers);
    const wsA = rows.find((r) => r.userId === a.user.id)!.workspaceId;
    const wsB = rows.find((r) => r.userId === b.user.id)!.workspaceId;
    expect(wsA).not.toBe(wsB);
    const plans = (await db.select().from(workspaces)).map((w) => w.plan);
    expect(plans).toEqual(["cloud_solo", "cloud_solo"]);
  });
});
