import { createHmac, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { subscriptions, workspaces } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { createTestDb } from "@/test/db";
import { createWorkspace } from "@/test/factories";
import { decideAccess, getAccess, readOnlyWorkspaceIds } from "./access";
import { accessConfig, subscriptionProvider, type AccessConfig } from "./config";
import { polarProvider, verifyPolarSignature, type PolarProducts } from "./polar";
import { WebhookVerificationError, type WebhookEvent } from "./provider";
import { applyWebhookEvent } from "./subscriptions";

const DAY = 86_400_000;
const ON: AccessConfig = { deployment: "cloud", billingEnabled: true, trialDays: 7 };
const PRODUCTS: PolarProducts = {
  "cloud_solo:month": "prod_solo_m",
  "cloud_solo:year": "prod_solo_y",
  "cloud_studio:month": "prod_studio_m",
  "cloud_studio:year": "prod_studio_y",
};

describe("Polar webhook signatures", () => {
  // Computed outside Node: printf '%s' 'msg_1.1700000000.{}' |
  //   openssl dgst -sha256 -hmac 'test-key-32-bytes-long-for-hmac!' -binary | base64
  const keyText = "test-key-32-bytes-long-for-hmac!";
  const secret = `whsec_${Buffer.from(keyText).toString("base64")}`;
  const expected = "BBiOjD8fDbd+NImYpVIQAR6kDUT8jMZx7jvlICI04GA=";
  const headers = (sig: string, ts = "1700000000", id = "msg_1") =>
    new Headers({ "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": sig });
  const at = 1_700_000_000_000;

  it("accepts a base64 key and a legacy UTF-8 key, and several signatures", async () => {
    await expect(
      verifyPolarSignature("{}", headers(`v1,${expected}`), secret, at),
    ).resolves.toBeUndefined();
    const legacy = createHmac("sha256", secret).update("msg_1.1700000000.{}").digest("base64");
    await expect(
      verifyPolarSignature("{}", headers(`v1,${legacy}`), secret, at),
    ).resolves.toBeUndefined();
    await expect(
      verifyPolarSignature("{}", headers(`v1,AAAA v1,${expected}`), secret, at),
    ).resolves.toBeUndefined();
  });

  it("refuses a wrong signature, a changed body, an old timestamp, missing headers and no secret", async () => {
    const bad = (p: Promise<void>) => expect(p).rejects.toBeInstanceOf(WebhookVerificationError);
    await bad(verifyPolarSignature("{}", headers("v1,AAAA"), secret, at));
    await bad(verifyPolarSignature('{"a":1}', headers(`v1,${expected}`), secret, at));
    await bad(verifyPolarSignature("{}", headers(`v1,${expected}`), secret, at + 6 * 60_000));
    await bad(verifyPolarSignature("{}", new Headers(), secret, at));
    await bad(verifyPolarSignature("{}", headers(`v1,${expected}`), "", at));
  });
});

describe("Polar provider", () => {
  const secret = `whsec_${randomBytes(24).toString("base64")}`;
  const calls: { url: string; body: unknown; auth: string | null }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({
      url,
      body: JSON.parse(String(init.body)),
      auth: new Headers(init.headers).get("authorization"),
    });
    return Response.json(
      url.endsWith("/v1/checkouts/")
        ? { url: "https://pay.test/c" }
        : { customer_portal_url: "https://pay.test/p" },
      { status: 201 },
    );
  }) as typeof fetch;
  const provider = polarProvider(
    {
      accessToken: "tok",
      webhookSecret: secret,
      apiUrl: "https://polar.test/",
      products: PRODUCTS,
    },
    fetcher,
  );

  it("creates a checkout for the chosen product and a portal session by workspace", async () => {
    const url = await provider.createCheckout({
      plan: "cloud_studio",
      interval: "year",
      workspaceId: "w1",
      email: "owner@example.com",
      successUrl: "https://app.test/ok",
      returnUrl: "https://app.test/back",
    });
    expect(url).toBe("https://pay.test/c");
    expect(calls[0]).toMatchObject({
      url: "https://polar.test/v1/checkouts/",
      auth: "Bearer tok",
      body: {
        products: ["prod_studio_y"],
        external_customer_id: "w1",
        metadata: { workspaceId: "w1" },
      },
    });
    expect(
      await provider.createPortal({ workspaceId: "w1", returnUrl: "https://app.test/back" }),
    ).toBe("https://pay.test/p");
    expect(calls[1]!.body).toEqual({
      external_customer_id: "w1",
      return_url: "https://app.test/back",
    });
  });

  it("reads a signed subscription event", async () => {
    const body = JSON.stringify({
      type: "subscription.active",
      data: {
        id: "sub_1",
        status: "active",
        product_id: "prod_solo_m",
        customer_id: "cus_1",
        customer: { external_id: "ignored-when-metadata-set" },
        metadata: { workspaceId: "w9" },
        current_period_end: "2027-01-01T00:00:00Z",
        cancel_at_period_end: false,
        created_at: "2026-12-01T00:00:00Z",
        modified_at: null,
      },
    });
    const ts = Math.floor(Date.now() / 1000);
    const key = Buffer.from(secret.slice(6), "base64");
    const sig = createHmac("sha256", key).update(`evt_1.${ts}.${body}`).digest("base64");
    const event = await provider.parseWebhook(
      body,
      new Headers({
        "webhook-id": "evt_1",
        "webhook-timestamp": String(ts),
        "webhook-signature": `v1,${sig}`,
      }),
    );
    expect(event.subscription).toMatchObject({
      workspaceId: "w9",
      plan: { plan: "cloud_solo", interval: "month" },
      status: "active",
      updatedAt: new Date("2026-12-01T00:00:00Z"),
    });
  });
});

describe("config", () => {
  const full = {
    DEPLOYMENT: "cloud",
    POLAR_ACCESS_TOKEN: "t",
    POLAR_WEBHOOK_SECRET: "whsec_x",
    POLAR_PRODUCT_SOLO_MONTHLY: "a",
    POLAR_PRODUCT_SOLO_YEARLY: "b",
    POLAR_PRODUCT_STUDIO_MONTHLY: "c",
    POLAR_PRODUCT_STUDIO_YEARLY: "d",
  } as unknown as NodeJS.ProcessEnv;
  it("turns billing on only in the cloud with every variable set", () => {
    expect(accessConfig(full).billingEnabled).toBe(true);
    expect(accessConfig({ ...full, DEPLOYMENT: "self_host" }).billingEnabled).toBe(false);
    expect(accessConfig({ ...full, POLAR_PRODUCT_STUDIO_YEARLY: "" }).billingEnabled).toBe(false);
    expect(subscriptionProvider({ ...full, POLAR_ACCESS_TOKEN: undefined })).toBeNull();
  });
  it("defaults the trial to 7 days and accepts 0", () => {
    expect(accessConfig(full).trialDays).toBe(7);
    expect(accessConfig({ ...full, CLOUD_TRIAL_DAYS: "0" }).trialDays).toBe(0);
    expect(accessConfig({ ...full, CLOUD_TRIAL_DAYS: "nope" }).trialDays).toBe(7);
  });
});

describe("access", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  it("never locks self-hosted, or the cloud before billing is set up", () => {
    const lapsed = { trialEndsAt: new Date(0) };
    expect(decideAccess({ ...ON, deployment: "self_host" }, lapsed, null, now).writable).toBe(true);
    expect(decideAccess({ ...ON, billingEnabled: false }, lapsed, null, now).writable).toBe(true);
  });
  it("is a trial, then read-only, and writable again while a subscription grants access", () => {
    const trial = { trialEndsAt: new Date(now.getTime() + DAY) };
    expect(decideAccess(ON, trial, null, now).state).toBe("trial");
    const over = { trialEndsAt: new Date(now.getTime() - 1) };
    expect(decideAccess(ON, over, null, now).state).toBe("read_only");
    const sub = (status: string) => ({ status, cancelAtPeriodEnd: false, currentPeriodEnd: null });
    for (const s of ["active", "trialing", "past_due"]) {
      expect(decideAccess(ON, over, sub(s), now).state).toBe("subscribed");
    }
    for (const s of ["canceled", "unpaid", "incomplete", "incomplete_expired"]) {
      expect(decideAccess(ON, over, sub(s), now).state).toBe("read_only");
    }
  });
});

describe("subscriptions in the database", () => {
  let db: AnyDb;
  let close: () => Promise<void>;
  beforeEach(async () => ({ db, close } = await createTestDb()));
  afterEach(async () => close());

  const now = new Date("2026-12-10T12:00:00Z");
  let n = 0;
  const event = (
    workspaceId: string,
    over: Partial<NonNullable<WebhookEvent["subscription"]>> = {},
    type = "subscription.updated",
  ): WebhookEvent => ({
    id: `evt_${++n}`,
    type,
    subscription: {
      provider: "polar",
      providerSubscriptionId: "sub_1",
      providerCustomerId: "cus_1",
      workspaceId,
      plan: { plan: "cloud_studio", interval: "month" },
      status: "active",
      currentPeriodEnd: new Date("2027-01-10T00:00:00Z"),
      cancelAtPeriodEnd: false,
      updatedAt: new Date("2026-12-10T10:00:00Z"),
      ...over,
    },
  });
  const silent = () => {};

  it("starts a trial on first check, then reads read-only once it ends", async () => {
    const { workspace } = await createWorkspace(db, { plan: "cloud_solo" });
    const first = await getAccess(db, ON, workspace.id, now);
    expect(first).toMatchObject({ state: "trial", trialEndsAt: new Date(now.getTime() + 7 * DAY) });
    const later = await getAccess(db, ON, workspace.id, new Date(now.getTime() + 8 * DAY));
    expect(later.state).toBe("read_only");
    // Self-hosted rows are never touched, whatever the config says.
    const { workspace: self } = await createWorkspace(db);
    await readOnlyWorkspaceIds(db, ON, now);
    const [row] = await db.select().from(workspaces).where(eq(workspaces.id, self.id));
    expect(row!.trialEndsAt).toBeNull();
  });

  it("applies an event once, ignores replays, stale and unknown events, and unlocks a lapsed studio", async () => {
    const { workspace } = await createWorkspace(db, {
      plan: "cloud_solo",
      trialEndsAt: new Date(now.getTime() - DAY),
    });
    expect(await readOnlyWorkspaceIds(db, ON, now)).toEqual(new Set([workspace.id]));

    const e = event(workspace.id);
    expect(await applyWebhookEvent(db, ON, e, silent, now)).toBe("applied");
    expect(await applyWebhookEvent(db, ON, e, silent, now)).toBe("duplicate");
    const [ws] = await db.select().from(workspaces).where(eq(workspaces.id, workspace.id));
    expect(ws).toMatchObject({ plan: "cloud_studio", automationsResumeAt: now });
    expect((await getAccess(db, ON, workspace.id, now)).state).toBe("subscribed");
    expect(await readOnlyWorkspaceIds(db, ON, now)).toEqual(new Set());

    // An older event arriving late changes nothing.
    const old = event(workspace.id, {
      status: "incomplete",
      updatedAt: new Date("2026-12-10T09:00:00Z"),
    });
    expect(await applyWebhookEvent(db, ON, old, silent, now)).toBe("stale");

    // Cancel at period end keeps access; revoke ends it.
    await applyWebhookEvent(
      db,
      ON,
      event(workspace.id, { cancelAtPeriodEnd: true, updatedAt: new Date("2026-12-10T11:00:00Z") }),
      silent,
      now,
    );
    expect(await getAccess(db, ON, workspace.id, now)).toMatchObject({
      state: "subscribed",
      cancelAtPeriodEnd: true,
    });
    await applyWebhookEvent(
      db,
      ON,
      event(
        workspace.id,
        { status: "canceled", updatedAt: new Date("2026-12-10T11:30:00Z") },
        "subscription.revoked",
      ),
      silent,
      now,
    );
    expect((await getAccess(db, ON, workspace.id, now)).state).toBe("read_only");

    // Unknown product, unknown workspace, self-hosted workspace and non-subscription events are ignored.
    expect(await applyWebhookEvent(db, ON, event(workspace.id, { plan: null }), silent, now)).toBe(
      "ignored",
    );
    expect(
      await applyWebhookEvent(db, ON, event("00000000-0000-4000-8000-000000000000"), silent, now),
    ).toBe("ignored");
    const { workspace: self } = await createWorkspace(db);
    expect(
      await applyWebhookEvent(
        db,
        ON,
        event(self.id, { providerSubscriptionId: "sub_x" }),
        silent,
        now,
      ),
    ).toBe("ignored");
    expect(
      await applyWebhookEvent(
        db,
        ON,
        { id: "evt_order", type: "order.paid", subscription: null },
        silent,
        now,
      ),
    ).toBe("ignored");
    expect(await db.select().from(subscriptions)).toHaveLength(1);
  });

  it("a late event for an ended subscription cannot replace a newer active one", async () => {
    const { workspace } = await createWorkspace(db, {
      plan: "cloud_solo",
      trialEndsAt: new Date(now.getTime() - DAY),
    });
    await applyWebhookEvent(
      db,
      ON,
      event(workspace.id, { providerSubscriptionId: "sub_new" }),
      silent,
      now,
    );
    const late = event(workspace.id, {
      providerSubscriptionId: "sub_old",
      status: "canceled",
      updatedAt: new Date("2026-12-10T11:00:00Z"),
    });
    expect(await applyWebhookEvent(db, ON, late, silent, now)).toBe("stale");
    expect((await getAccess(db, ON, workspace.id, now)).state).toBe("subscribed");
  });
});
