/**
 * What the app needs from a payment provider, for one studio's own account.
 * The Stripe implementation lives in ./stripe.ts; tests use memoryGateway.
 * Data functions take a `GatewayFactory` (studio secret key in, gateway out);
 * only actions and routes build the real one.
 */
export type AccountInfo = { id: string; chargesEnabled: boolean };

export type CheckoutRequest = {
  amount: number;
  currency: string;
  description: string;
  customerEmail: string | null;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
  /** Same key for the same attempt, so a double click does not open two sessions. */
  idempotencyKey: string;
};

export const WEBHOOK_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "account.updated",
] as const;

export interface PaymentGateway {
  /** Checks the key and reads the account it belongs to. */
  account(): Promise<AccountInfo>;
  /** Registers the studio's webhook endpoint and returns its signing secret. */
  createWebhookEndpoint(url: string): Promise<{ id: string; secret: string }>;
  deleteWebhookEndpoint(id: string): Promise<void>;
  createCheckout(request: CheckoutRequest): Promise<{ id: string; url: string }>;
}

export type GatewayFactory = (secretKey: string) => PaymentGateway;

/** A verified webhook event, reduced to the fields the app uses. */
export type CheckoutFields = {
  eventId: string;
  sessionId: string;
  amountTotal: number | null;
  currency: string | null;
  paymentIntentId: string | null;
  method: string | null;
  metadata: Record<string, string>;
};

export type BillingEvent =
  | ({ kind: "checkout_completed"; paymentStatus: string } & CheckoutFields)
  | ({ kind: "checkout_async"; outcome: "succeeded" | "failed" } & CheckoutFields)
  | ({ kind: "checkout_expired" } & CheckoutFields)
  | { kind: "account_updated"; eventId: string; chargesEnabled: boolean }
  | { kind: "ignored"; eventId: string; type: string };

/** In-memory accounts, keyed by secret key. For tests. */
export function memoryGateway() {
  const uid = () => Math.random().toString(36).slice(2, 12);
  const accounts = new Map<string, AccountInfo>();
  const endpoints: { id: string; url: string; secret: string; key: string }[] = [];
  const checkouts: (CheckoutRequest & { id: string; key: string })[] = [];
  const factory: GatewayFactory = (key) => ({
    async account() {
      if (!key.startsWith("sk_") && !key.startsWith("rk_"))
        throw new Error("Invalid API Key provided");
      if (!accounts.has(key)) accounts.set(key, { id: `acct_${uid()}`, chargesEnabled: true });
      return { ...accounts.get(key)! };
    },
    async createWebhookEndpoint(url) {
      const endpoint = { id: `we_${uid()}`, url, secret: `whsec_${uid()}`, key };
      endpoints.push(endpoint);
      return { id: endpoint.id, secret: endpoint.secret };
    },
    async deleteWebhookEndpoint(id) {
      const i = endpoints.findIndex((e) => e.id === id);
      if (i >= 0) endpoints.splice(i, 1);
    },
    async createCheckout(request) {
      const existing = checkouts.find(
        (c) => c.key === key && c.idempotencyKey === request.idempotencyKey,
      );
      if (existing) return { id: existing.id, url: `https://checkout.example.test/${existing.id}` };
      const id = `cs_test_${uid()}`;
      checkouts.push({ ...request, id, key });
      return { id, url: `https://checkout.example.test/${id}` };
    },
  });
  return { factory, accounts, endpoints, checkouts };
}
