import { getDb } from "@/db/client";
import { accessConfig, subscriptionProvider } from "@/lib/subscription/config";
import { WebhookVerificationError } from "@/lib/subscription/provider";
import { applyWebhookEvent } from "@/lib/subscription/subscriptions";

/**
 * Polar's webhook for cloud subscriptions to Clientoro itself (not a studio's
 * own Stripe payments). The Standard Webhooks signature over the raw body
 * proves the event is genuine. 400 for a bad signature; 200 for anything
 * verified, applied or not, so Polar stops retrying it.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const provider = subscriptionProvider();
  if (!provider) return Response.json({ error: "Not found" }, { status: 404 });
  let event;
  try {
    event = await provider.parseWebhook(raw, request.headers);
  } catch (error) {
    if (error instanceof WebhookVerificationError) {
      return Response.json({ error: "Invalid signature" }, { status: 400 });
    }
    throw error;
  }
  const result = await applyWebhookEvent(getDb(), accessConfig(), event);
  return Response.json({ result });
}
