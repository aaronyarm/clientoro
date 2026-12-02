import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { workspaces } from "@/db/schema";
import { connectionForWebhook } from "@/lib/billing/connection";
import { emailPaymentOutcome } from "@/lib/billing/notify";
import { billingConfig } from "@/lib/billing/server";
import { applyBillingEvent } from "@/lib/billing/webhooks";
import { isPublicToken } from "@/lib/esign/hash";
import { getMailer } from "@/lib/email/server";
import { toBillingEvent, verifyStripeEvent } from "@/lib/payments/stripe";
import { publicUrl } from "@/lib/public-url";

/**
 * Each studio's own Stripe webhook endpoint: /api/stripe/webhook/<token>.
 * The token picks the studio; the Stripe-Signature header, checked over the
 * raw body with that studio's signing secret, proves the event is genuine.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/stripe/webhook/[token]">) {
  const { token } = await ctx.params;
  const config = billingConfig();
  if (!config.ready)
    return Response.json({ error: "Payments are not configured" }, { status: 503 });
  if (!isPublicToken(token)) return Response.json({ error: "Unknown endpoint" }, { status: 404 });
  const db = getDb();
  const connection = await connectionForWebhook(db, config.key, token);
  if (!connection) return Response.json({ error: "Unknown endpoint" }, { status: 404 });

  const raw = await request.text();
  const event = verifyStripeEvent(raw, request.headers.get("stripe-signature"), [
    connection.secret,
  ]);
  if (!event) return Response.json({ error: "Invalid signature" }, { status: 400 });

  const outcome = await applyBillingEvent(db, connection.workspaceId, toBillingEvent(event));
  if (outcome.result === "payment") {
    try {
      const [ws] = await db
        .select({ name: workspaces.name })
        .from(workspaces)
        .where(eq(workspaces.id, outcome.workspaceId));
      await emailPaymentOutcome(
        db,
        getMailer(),
        outcome,
        (t) => publicUrl(`/p/invoice/${t}`),
        ws?.name ?? "Your studio",
      );
    } catch (error) {
      console.error(
        "[stripe] payment email failed:",
        error instanceof Error ? error.message : error,
      );
    }
  }
  return Response.json({ received: true, result: outcome.result });
}
