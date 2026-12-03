export type CloudPlan = "cloud_solo" | "cloud_studio";
export type Interval = "month" | "year";

/** A subscription as the provider reports it, reduced to what we store. */
export type ProviderSubscription = {
  provider: string;
  providerSubscriptionId: string;
  providerCustomerId: string;
  /** Our workspace id, from the checkout metadata (or the customer's external id). */
  workspaceId: string | null;
  /** Null when the product is not one of our four. */
  plan: { plan: CloudPlan; interval: Interval } | null;
  status: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  updatedAt: Date;
};

export type WebhookEvent = {
  /** Delivery id, so each delivery is applied once. */
  id: string;
  type: string;
  /** Present for subscription events; other events are acknowledged and ignored. */
  subscription: ProviderSubscription | null;
};

export class WebhookVerificationError extends Error {}

/** The cloud's payment provider for Clientoro subscriptions (Polar). Never used self-hosted. */
export interface SubscriptionProvider {
  readonly name: string;
  createCheckout(input: {
    plan: CloudPlan;
    interval: Interval;
    workspaceId: string;
    email: string;
    successUrl: string;
    returnUrl: string;
  }): Promise<string>;
  createPortal(input: { workspaceId: string; returnUrl: string }): Promise<string>;
  /** Checks the signature on the raw body and reads the event. Throws WebhookVerificationError. */
  parseWebhook(rawBody: string, headers: Headers): Promise<WebhookEvent>;
}
