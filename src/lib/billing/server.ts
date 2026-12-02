import "server-only";
import { getDb } from "@/db/client";
import { parseEncryptionKey, type FieldKey } from "@/lib/crypto";
import type { GatewayFactory } from "@/lib/payments/gateway";
import { stripeGatewayFactory } from "@/lib/payments/stripe";
import { connectionState, getConnection } from "./connection";

export type BillingConfig =
  { ready: true; factory: GatewayFactory; key: FieldKey } | { ready: false; missing: string[] };

/**
 * Studios connect their own Stripe accounts, so the server needs no Stripe
 * keys of its own: only ENCRYPTION_KEY, to store each studio's key encrypted.
 * Nothing here throws; without the key, studios see a setup message.
 */
export function billingConfig(): BillingConfig {
  const key = parseEncryptionKey(process.env.ENCRYPTION_KEY);
  if (!key) return { ready: false, missing: ["ENCRYPTION_KEY"] };
  return {
    ready: true,
    factory: stripeGatewayFactory(process.env.STRIPE_API_BASE || undefined),
    key,
  };
}

/** For studio pages: whether this server can store payment keys, and the studio's Stripe state. */
export async function paymentSetup(workspaceId: string) {
  const config = billingConfig();
  const row = await getConnection(getDb(), workspaceId);
  return {
    configured: config.ready,
    missing: config.ready ? [] : config.missing,
    state: connectionState(row),
    livemode: row?.livemode ?? false,
    webhookToken: row?.webhookToken ?? null,
  };
}
