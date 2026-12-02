// A stand-in for Polar's API in end-to-end tests. Never used in production; the
// app reaches it only through POLAR_API_URL.
//
// It implements what the app calls (create checkout, create customer portal
// session) plus two pages a test clicks through: a checkout page with
// "Pay (test)" and a portal page with "Cancel subscription now". Each sends
// Polar-shaped, Standard-Webhooks-signed events to the app, so the real
// signature check and idempotency code runs.
//
// Env: FAKE_POLAR_PORT (default 12112), FAKE_POLAR_TOKEN, FAKE_POLAR_WEBHOOK_SECRET (whsec_...),
// FAKE_POLAR_WEBHOOK_URL (the app's /api/subscription/webhook).
import { createHmac, randomUUID } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.FAKE_POLAR_PORT ?? 12112);
const TOKEN = process.env.FAKE_POLAR_TOKEN ?? "";
const SECRET = process.env.FAKE_POLAR_WEBHOOK_SECRET ?? "";
const WEBHOOK_URL = process.env.FAKE_POLAR_WEBHOOK_URL ?? "";
const ORIGIN = `http://127.0.0.1:${PORT}`;
if (!TOKEN || !SECRET.startsWith("whsec_") || !WEBHOOK_URL) {
  console.error(
    "Set FAKE_POLAR_TOKEN, FAKE_POLAR_WEBHOOK_SECRET (whsec_...) and FAKE_POLAR_WEBHOOK_URL.",
  );
  process.exit(1);
}

const checkouts = new Map();
/** By external customer id (the workspace id). */
const subscriptions = new Map();
const portals = new Map();

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function sendEvent(type, sub) {
  const body = JSON.stringify({
    type,
    timestamp: new Date().toISOString(),
    api_version: "2026-10",
    data: sub,
  });
  const id = `msg_${randomUUID()}`;
  const ts = Math.floor(Date.now() / 1000);
  const key = Buffer.from(SECRET.slice("whsec_".length), "base64");
  const signature = createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
  const res = await fetch(WEBHOOK_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": String(ts),
      "webhook-signature": `v1,${signature}`,
    },
    body,
  });
  console.log(`fake-polar: ${type} -> ${res.status}`);
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data));
  });
}

function page(res, title, inner) {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(
    `<!doctype html><html><head><title>${escape(title)}</title></head><body style="font-family:sans-serif;padding:32px"><h1>${escape(title)}</h1>${inner}</body></html>`,
  );
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", ORIGIN);
  const json = (status, value) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(value));
  };

  if (req.method === "POST" && url.pathname.startsWith("/v1/")) {
    if (req.headers.authorization !== `Bearer ${TOKEN}`)
      return json(401, { error: "Unauthorized" });
    const body = JSON.parse((await readBody(req)) || "{}");
    if (url.pathname === "/v1/checkouts/") {
      const id = randomUUID();
      checkouts.set(id, body);
      return json(201, { id, status: "open", url: `${ORIGIN}/checkout/${id}` });
    }
    if (url.pathname === "/v1/customer-sessions/") {
      const id = randomUUID();
      portals.set(id, body);
      return json(201, { token: id, customer_portal_url: `${ORIGIN}/portal/${id}` });
    }
    return json(404, { error: "Not found" });
  }

  const checkout = url.pathname.match(/^\/checkout\/([\w-]+)(\/pay)?$/);
  if (checkout) {
    const data = checkouts.get(checkout[1]);
    if (!data) return json(404, { error: "Unknown checkout" });
    if (req.method === "GET") {
      return page(
        res,
        "Fake Polar checkout",
        `<p>Test payment only. No money moves.</p><p>Product: ${escape(data.products[0])}</p><form method="post" action="/checkout/${checkout[1]}/pay"><button>Pay (test)</button></form>`,
      );
    }
    const now = new Date();
    const sub = {
      id: `sub_${randomUUID()}`,
      status: "active",
      product_id: data.products[0],
      customer_id: `cus_${data.external_customer_id}`,
      customer: { external_id: data.external_customer_id },
      metadata: data.metadata ?? {},
      current_period_end: new Date(now.getTime() + 30 * 86_400_000).toISOString(),
      cancel_at_period_end: false,
      created_at: now.toISOString(),
      modified_at: now.toISOString(),
    };
    subscriptions.set(data.external_customer_id, sub);
    await sendEvent("subscription.created", { ...sub, status: "incomplete" });
    await sendEvent("subscription.active", sub);
    res.writeHead(303, { location: data.success_url });
    return res.end();
  }

  const portal = url.pathname.match(/^\/portal\/([\w-]+)(\/cancel)?$/);
  if (portal) {
    const data = portals.get(portal[1]);
    if (!data) return json(404, { error: "Unknown session" });
    if (req.method === "GET") {
      return page(
        res,
        "Fake Polar customer portal",
        `<form method="post" action="/portal/${portal[1]}/cancel"><button>Cancel subscription now</button></form>`,
      );
    }
    const sub = subscriptions.get(data.external_customer_id);
    if (sub) {
      const revoked = {
        ...sub,
        status: "canceled",
        modified_at: new Date(Date.now() + 1000).toISOString(),
      };
      subscriptions.set(data.external_customer_id, revoked);
      await sendEvent("subscription.revoked", revoked);
    }
    res.writeHead(303, { location: data.return_url });
    return res.end();
  }

  if (url.pathname === "/_health") return json(200, { ok: true });
  json(404, { error: "Not found" });
});

server.listen(PORT, "127.0.0.1", () => console.log(`fake-polar on ${ORIGIN}`));
