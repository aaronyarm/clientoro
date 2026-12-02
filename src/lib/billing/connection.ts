import { eq } from "drizzle-orm";
import { stripeConnections } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { decryptField, encryptField, type FieldKey } from "@/lib/crypto";
import { newPublicToken } from "@/lib/esign/hash";
import type { GatewayFactory, PaymentGateway } from "@/lib/payments/gateway";

export type ConnectionState = "not_connected" | "needs_webhook" | "ready";

export async function getConnection(db: AnyDb, workspaceId: string) {
  const [row] = await db
    .select()
    .from(stripeConnections)
    .where(eq(stripeConnections.workspaceId, workspaceId));
  return row ?? null;
}

export function connectionState(
  row: { chargesEnabled: boolean; webhookSecretEncrypted: string | null } | null,
): ConnectionState {
  if (!row) return "not_connected";
  return row.webhookSecretEncrypted && row.chargesEnabled ? "ready" : "needs_webhook";
}

/** A gateway that acts on this workspace's own Stripe account. */
export async function studioGateway(
  db: AnyDb,
  factory: GatewayFactory,
  key: FieldKey,
  workspaceId: string,
): Promise<PaymentGateway | null> {
  const row = await getConnection(db, workspaceId);
  return row ? factory(decryptField(key, row.secretKeyEncrypted)) : null;
}

export type ConnectResult =
  | { ok: true; state: ConnectionState; livemode: boolean }
  | { ok: false; field?: "secretKey" | "webhookSecret"; error: string };

const KEY_PATTERN = /^(sk|rk)_(test|live)_[A-Za-z0-9_]{6,}$/;

/**
 * Connects the studio's own Stripe account. The key is checked against Stripe,
 * then a webhook endpoint for this studio is registered with it. If the key
 * may not create endpoints (some restricted keys), the studio can paste the
 * signing secret of an endpoint it created in the Stripe dashboard instead.
 */
export async function connectStripe(
  db: AnyDb,
  factory: GatewayFactory,
  key: FieldKey,
  workspaceId: string,
  input: { secretKey: string; webhookSecret: string | null; webhookUrl: (token: string) => string },
): Promise<ConnectResult> {
  const secretKey = input.secretKey.trim();
  if (secretKey.startsWith("pk_")) {
    return {
      ok: false,
      field: "secretKey",
      error: "That's a publishable key. Use a secret key (sk_…) or a restricted key (rk_…).",
    };
  }
  if (!KEY_PATTERN.test(secretKey)) {
    return {
      ok: false,
      field: "secretKey",
      error: "Paste a Stripe secret key (sk_…) or restricted key (rk_…).",
    };
  }
  const webhookSecret = input.webhookSecret?.trim() || null;
  if (webhookSecret && !webhookSecret.startsWith("whsec_")) {
    return {
      ok: false,
      field: "webhookSecret",
      error: "A webhook signing secret starts with whsec_.",
    };
  }
  const gateway = factory(secretKey);
  let account;
  try {
    account = await gateway.account();
  } catch {
    return {
      ok: false,
      field: "secretKey",
      error: "Stripe didn't accept this key. Check it and try again.",
    };
  }

  const existing = await getConnection(db, workspaceId);
  const token = existing?.webhookToken ?? newPublicToken();
  let endpoint: { id: string | null; secret: string } | null = webhookSecret
    ? { id: null, secret: webhookSecret }
    : null;
  if (!endpoint) {
    try {
      const created = await gateway.createWebhookEndpoint(input.webhookUrl(token));
      endpoint = created;
    } catch {
      endpoint = null; // the studio adds the endpoint by hand; see the settings page
    }
  }
  if (existing?.webhookEndpointId && endpoint?.id && existing.webhookEndpointId !== endpoint.id) {
    await removeEndpoint(factory, key, existing);
  }
  const values = {
    accountIdEncrypted: encryptField(key, account.id),
    secretKeyEncrypted: encryptField(key, secretKey),
    webhookSecretEncrypted: endpoint ? encryptField(key, endpoint.secret) : null,
    webhookEndpointId: endpoint?.id ?? null,
    webhookToken: token,
    livemode: secretKey.includes("_live_"),
    chargesEnabled: account.chargesEnabled,
  };
  await db
    .insert(stripeConnections)
    .values({ workspaceId, ...values })
    .onConflictDoUpdate({ target: stripeConnections.workspaceId, set: values });
  const row = await getConnection(db, workspaceId);
  return { ok: true, state: connectionState(row), livemode: values.livemode };
}

async function removeEndpoint(
  factory: GatewayFactory,
  key: FieldKey,
  row: { secretKeyEncrypted: string; webhookEndpointId: string | null },
) {
  if (!row.webhookEndpointId) return;
  try {
    await factory(decryptField(key, row.secretKeyEncrypted)).deleteWebhookEndpoint(
      row.webhookEndpointId,
    );
  } catch {
    // The endpoint may already be gone; the studio can remove it in Stripe.
  }
}

/** Unlinks the Stripe account and removes the webhook endpoint Clientoro made. */
export async function disconnectStripe(
  db: AnyDb,
  factory: GatewayFactory,
  key: FieldKey,
  workspaceId: string,
) {
  const row = await getConnection(db, workspaceId);
  if (!row) return;
  await removeEndpoint(factory, key, row);
  await db.delete(stripeConnections).where(eq(stripeConnections.workspaceId, workspaceId));
}

/** For the webhook route: the connection a webhook URL belongs to, with its signing secret. */
export async function connectionForWebhook(db: AnyDb, key: FieldKey, token: string) {
  const [row] = await db
    .select()
    .from(stripeConnections)
    .where(eq(stripeConnections.webhookToken, token));
  if (!row?.webhookSecretEncrypted) return null;
  return { workspaceId: row.workspaceId, secret: decryptField(key, row.webhookSecretEncrypted) };
}

/** Saves the signing secret of a webhook endpoint the studio created by hand. */
export async function setWebhookSecret(
  db: AnyDb,
  key: FieldKey,
  workspaceId: string,
  secret: string,
) {
  const value = secret.trim();
  if (!value.startsWith("whsec_"))
    return { ok: false as const, error: "A webhook signing secret starts with whsec_." };
  const rows = await db
    .update(stripeConnections)
    .set({ webhookSecretEncrypted: encryptField(key, value), webhookEndpointId: null })
    .where(eq(stripeConnections.workspaceId, workspaceId))
    .returning({ id: stripeConnections.workspaceId });
  return rows.length > 0
    ? { ok: true as const }
    : { ok: false as const, error: "Connect Stripe first." };
}
