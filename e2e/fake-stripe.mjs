// A tiny local stand-in for the parts of the Stripe API the E2E touches: the
// account behind an API key, webhook endpoints, Checkout Sessions, and a
// hosted "pay" page that sends a signed checkout.session.completed webhook to
// the studio's endpoint, as Stripe would. Test-only: it lives under e2e/ and the app
// reaches it only through STRIPE_API_BASE.
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import Stripe from "stripe";

const PORT = Number(process.env.FAKE_STRIPE_PORT ?? 12111);

const accounts = new Map(); // by API key
const endpoints = new Map(); // by id
const sessions = new Map();
let lastEvent = null;
const id = (prefix) => `${prefix}_${randomBytes(8).toString("hex")}`;

const readBody = (req) =>
  new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data));
  });

const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};
const html = (res, body) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>Test Stripe</title>
<body style="font-family:system-ui;max-width:28rem;margin:3rem auto;padding:0 1rem">${body}</body>`);
};
const redirect = (res, to) => {
  res.writeHead(303, { location: to });
  res.end();
};

async function deliver(endpoint, payload) {
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: endpoint.secret });
  lastEvent = { url: endpoint.url, payload, header };
  return post(lastEvent);
}

async function post({ url, payload, header }) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": header },
    body: payload,
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

const apiKey = (req) => (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  const body = new URLSearchParams(req.method === "POST" ? await readBody(req) : "");
  const path = url.pathname;

  if (path === "/_health") return json(res, 200, { ok: true });

  // --- API (called by stripe-node in the app, with the studio's key) ---
  const key = apiKey(req);
  if (path.startsWith("/v1/") && !/^(sk|rk)_test_/.test(key)) {
    return json(res, 401, {
      error: { type: "invalid_request_error", message: "Invalid API Key provided" },
    });
  }
  if (req.method === "GET" && path === "/v1/account") {
    if (!accounts.has(key)) {
      accounts.set(key, {
        id: id("acct"),
        object: "account",
        charges_enabled: true,
        details_submitted: true,
      });
    }
    return json(res, 200, accounts.get(key));
  }
  if (req.method === "POST" && path === "/v1/webhook_endpoints") {
    const endpoint = {
      id: id("we"),
      object: "webhook_endpoint",
      url: body.get("url"),
      secret: id("whsec"),
      key,
    };
    endpoints.set(endpoint.id, endpoint);
    return json(res, 200, endpoint);
  }
  const endpointMatch = path.match(/^\/v1\/webhook_endpoints\/(we_[a-f0-9]+)$/);
  if (req.method === "DELETE" && endpointMatch) {
    endpoints.delete(endpointMatch[1]);
    return json(res, 200, { id: endpointMatch[1], object: "webhook_endpoint", deleted: true });
  }
  if (req.method === "POST" && path === "/v1/checkout/sessions") {
    const metadata = {};
    for (const [k, v] of body) {
      const m = k.match(/^metadata\[(.+)\]$/);
      if (m) metadata[m[1]] = v;
    }
    const session = {
      id: id("cs_test"),
      object: "checkout.session",
      key,
      amount_total: Number(body.get("line_items[0][price_data][unit_amount]")),
      currency: body.get("line_items[0][price_data][currency]"),
      name: body.get("line_items[0][price_data][product_data][name]"),
      success_url: body.get("success_url"),
      cancel_url: body.get("cancel_url"),
      metadata,
    };
    session.url = `http://localhost:${PORT}/pay/${session.id}`;
    sessions.set(session.id, session);
    return json(res, 200, session);
  }

  // --- Hosted pages (opened in the browser) ---
  const payMatch = path.match(/^\/pay\/(cs_test_[a-f0-9]+)$/);
  if (payMatch) {
    const session = sessions.get(payMatch[1]);
    if (!session) return json(res, 404, { error: "No such session" });
    if (req.method === "GET") {
      return html(
        res,
        `<h1>Test checkout</h1><p>${session.name}</p><p id="amount">${session.amount_total} ${session.currency}</p>
<form method="post"><button>Pay</button></form><p><a href="${session.cancel_url}">Back</a></p>`,
      );
    }
    const endpoint = [...endpoints.values()].find((e) => e.key === session.key);
    if (!endpoint) return json(res, 400, { error: "The studio has no webhook endpoint" });
    const payload = JSON.stringify({
      id: id("evt"),
      object: "event",
      type: "checkout.session.completed",
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          id: session.id,
          object: "checkout.session",
          payment_status: "paid",
          amount_total: session.amount_total,
          currency: session.currency,
          payment_intent: id("pi"),
          payment_method_types: ["card"],
          metadata: session.metadata,
        },
      },
    });
    const result = await deliver(endpoint, payload);
    if (result.status !== 200) return json(res, 502, { error: "webhook failed", result });
    return redirect(res, session.success_url);
  }

  // --- Test controls ---
  if (req.method === "POST" && path === "/_replay") {
    if (!lastEvent) return json(res, 404, { error: "no event yet" });
    return json(res, 200, await post(lastEvent));
  }

  json(res, 404, { error: { message: `Not handled by the test stand-in: ${req.method} ${path}` } });
}).listen(PORT, () => console.log(`Fake Stripe on http://localhost:${PORT}`));
