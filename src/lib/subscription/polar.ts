import {
  WebhookVerificationError,
  type CloudPlan,
  type Interval,
  type ProviderSubscription,
  type SubscriptionProvider,
  type WebhookEvent,
} from "./provider";

export type PolarProducts = Record<`${CloudPlan}:${Interval}`, string>;

export type PolarConfig = {
  accessToken: string;
  webhookSecret: string;
  /** https://api.polar.sh, https://sandbox-api.polar.sh, or the E2E stand-in. */
  apiUrl: string;
  products: PolarProducts;
};

const TOLERANCE_SECONDS = 5 * 60;

function base64ToBytes(value: string): Uint8Array | null {
  try {
    return new Uint8Array(Buffer.from(value, "base64"));
  } catch {
    return null;
  }
}

/**
 * Polar signs `${webhook-id}.${webhook-timestamp}.${body}` with HMAC-SHA256
 * (Standard Webhooks), with a 5-minute timestamp tolerance. Secrets made before
 * 8 September 2026 use the UTF-8 bytes of the whole `whsec_...` string as the
 * key; newer ones use the base64-decoded part after `whsec_`. Both are tried, as
 * Polar's own SDK does (checked in @polar-sh/sdk 1.3.3 on 2 December 2026).
 */
export async function verifyPolarSignature(
  rawBody: string,
  headers: Headers,
  secret: string,
  now = Date.now(),
): Promise<void> {
  if (!secret) throw new WebhookVerificationError("Webhook secret is not set.");
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!id || !timestamp || !signatures) throw new WebhookVerificationError("Missing headers.");
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > TOLERANCE_SECONDS) {
    throw new WebhookVerificationError("Timestamp out of range.");
  }
  const content = new TextEncoder().encode(`${id}.${Math.floor(ts)}.${rawBody}`);
  const keys: Uint8Array[] = [new TextEncoder().encode(secret)];
  const decoded = base64ToBytes(secret.startsWith("whsec_") ? secret.slice(6) : secret);
  if (decoded && decoded.byteLength) keys.push(decoded);
  for (const key of keys) {
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      key as BufferSource,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    for (const entry of signatures.split(" ")) {
      const [version, signature] = entry.split(",", 2);
      if (version !== "v1" || !signature) continue;
      const bytes = base64ToBytes(signature);
      if (
        bytes &&
        (await crypto.subtle.verify("HMAC", cryptoKey, bytes as BufferSource, content))
      ) {
        return;
      }
    }
  }
  throw new WebhookVerificationError("No matching signature.");
}

type PolarSubscription = {
  id: string;
  status: string;
  product_id: string;
  customer_id: string;
  customer?: { external_id?: string | null } | null;
  metadata?: Record<string, unknown> | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean;
  created_at: string;
  modified_at?: string | null;
};

export function polarProvider(
  config: PolarConfig,
  fetcher: typeof fetch = fetch,
): SubscriptionProvider {
  const api = config.apiUrl.replace(/\/$/, "");
  const byProduct = new Map(
    Object.entries(config.products).map(([key, product]) => {
      const [plan, interval] = key.split(":") as [CloudPlan, Interval];
      return [product, { plan, interval }] as const;
    }),
  );

  async function post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetcher(`${api}${path}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.accessToken}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Polar ${path} failed with HTTP ${res.status}`);
    return (await res.json()) as T;
  }

  function toSubscription(s: PolarSubscription): ProviderSubscription {
    const fromMetadata = s.metadata?.workspaceId;
    return {
      provider: "polar",
      providerSubscriptionId: s.id,
      providerCustomerId: s.customer_id,
      // The checkout's metadata names the workspace that paid; the customer's
      // external id (also the workspace id) is the fallback.
      workspaceId:
        typeof fromMetadata === "string" ? fromMetadata : (s.customer?.external_id ?? null),
      plan: byProduct.get(s.product_id) ?? null,
      status: s.status,
      currentPeriodEnd: s.current_period_end ? new Date(s.current_period_end) : null,
      cancelAtPeriodEnd: Boolean(s.cancel_at_period_end),
      updatedAt: new Date(s.modified_at ?? s.created_at),
    };
  }

  return {
    name: "polar",
    async createCheckout(input) {
      const checkout = await post<{ url: string }>("/v1/checkouts/", {
        products: [config.products[`${input.plan}:${input.interval}`]],
        external_customer_id: input.workspaceId,
        customer_email: input.email,
        metadata: { workspaceId: input.workspaceId },
        success_url: input.successUrl,
        return_url: input.returnUrl,
      });
      return checkout.url;
    },
    async createPortal(input) {
      const session = await post<{ customer_portal_url: string }>("/v1/customer-sessions/", {
        external_customer_id: input.workspaceId,
        return_url: input.returnUrl,
      });
      return session.customer_portal_url;
    },
    async parseWebhook(rawBody, headers): Promise<WebhookEvent> {
      await verifyPolarSignature(rawBody, headers, config.webhookSecret);
      let event: { type?: unknown; data?: unknown };
      try {
        event = JSON.parse(rawBody);
      } catch {
        throw new WebhookVerificationError("Body is not JSON.");
      }
      const type = typeof event.type === "string" ? event.type : "unknown";
      const data = event.data as PolarSubscription | undefined;
      const isSubscription = type.startsWith("subscription.") && typeof data?.id === "string";
      return {
        id: headers.get("webhook-id")!,
        type,
        subscription: isSubscription ? toSubscription(data!) : null,
      };
    },
  };
}
