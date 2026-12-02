import Stripe from "stripe";
import {
  WEBHOOK_EVENTS,
  type BillingEvent,
  type CheckoutFields,
  type GatewayFactory,
  type PaymentGateway,
} from "./gateway";

/**
 * Each studio connects its own Stripe account with its own API key (a secret
 * key, or a restricted key with Checkout Sessions and Webhook Endpoints write
 * access). Checkout runs on that account, so the money goes to the studio.
 */
export function createStripeClient(secretKey: string, apiBase?: string): Stripe {
  const options: Stripe.StripeConfig = { telemetry: false, appInfo: { name: "Clientoro" } };
  if (apiBase) {
    // For a local Stripe stand-in (tests) or an egress proxy.
    const url = new URL(apiBase);
    options.host = url.hostname;
    options.port = url.port || (url.protocol === "https:" ? 443 : 80);
    options.protocol = url.protocol === "https:" ? "https" : "http";
  }
  return new Stripe(secretKey, options);
}

export function stripeGatewayFactory(apiBase?: string): GatewayFactory {
  return (secretKey) => stripeGateway(createStripeClient(secretKey, apiBase));
}

export function stripeGateway(stripe: Stripe): PaymentGateway {
  return {
    async account() {
      const account = await stripe.accounts.retrieveCurrent();
      return { id: account.id, chargesEnabled: account.charges_enabled ?? false };
    },
    async createWebhookEndpoint(url) {
      const endpoint = await stripe.webhookEndpoints.create({
        url,
        enabled_events: [...WEBHOOK_EVENTS],
        description: "Clientoro invoice payments",
      });
      if (!endpoint.secret) throw new Error("Stripe returned a webhook endpoint without a secret");
      return { id: endpoint.id, secret: endpoint.secret };
    },
    async deleteWebhookEndpoint(id) {
      await stripe.webhookEndpoints.del(id);
    },
    async createCheckout(r) {
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: r.currency.toLowerCase(),
                unit_amount: r.amount,
                product_data: { name: r.description },
              },
            },
          ],
          success_url: r.successUrl,
          cancel_url: r.cancelUrl,
          ...(r.customerEmail ? { customer_email: r.customerEmail } : {}),
          metadata: r.metadata,
          payment_intent_data: { metadata: r.metadata },
        },
        { idempotencyKey: r.idempotencyKey },
      );
      if (!session.url) throw new Error("Stripe returned a Checkout Session without a URL");
      return { id: session.id, url: session.url };
    },
  };
}

function checkoutFields(event: Stripe.Event, session: Stripe.Checkout.Session): CheckoutFields {
  const intent = session.payment_intent;
  const types = session.payment_method_types ?? [];
  return {
    eventId: event.id,
    sessionId: session.id,
    amountTotal: session.amount_total ?? null,
    currency: session.currency ?? null,
    paymentIntentId: typeof intent === "string" ? intent : (intent?.id ?? null),
    method: types.length === 1 ? types[0]! : null,
    metadata: { ...(session.metadata ?? {}) },
  };
}

/** Reduces a Stripe event to what the app acts on. */
export function toBillingEvent(event: Stripe.Event): BillingEvent {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      return {
        kind: "checkout_completed",
        paymentStatus: session.payment_status,
        ...checkoutFields(event, session),
      };
    }
    case "checkout.session.async_payment_succeeded":
      return {
        kind: "checkout_async",
        outcome: "succeeded",
        ...checkoutFields(event, event.data.object),
      };
    case "checkout.session.async_payment_failed":
      return {
        kind: "checkout_async",
        outcome: "failed",
        ...checkoutFields(event, event.data.object),
      };
    case "checkout.session.expired":
      return { kind: "checkout_expired", ...checkoutFields(event, event.data.object) };
    case "account.updated":
      return {
        kind: "account_updated",
        eventId: event.id,
        chargesEnabled: event.data.object.charges_enabled ?? false,
      };
    default:
      return { kind: "ignored", eventId: event.id, type: event.type };
  }
}

/**
 * Verifies the Stripe-Signature header over the raw body against the
 * studio's endpoint secret(s).
 */
export function verifyStripeEvent(
  rawBody: string,
  signature: string | null,
  secrets: string[],
): Stripe.Event | null {
  if (!signature) return null;
  for (const secret of secrets) {
    try {
      return Stripe.webhooks.constructEvent(rawBody, signature, secret);
    } catch {
      // try the next secret
    }
  }
  return null;
}
