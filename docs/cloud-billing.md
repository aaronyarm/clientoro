# How does cloud billing work?

This page is for whoever runs the hosted cloud. Self-hosted Clientoro has no billing: every feature is on, nothing is ever locked, and none of this code runs.

## What does a cloud studio get?

- A free trial, 7 days by default (`CLOUD_TRIAL_DAYS`), with no card. The trial starts at sign-up. Studios that signed up before billing was switched on get a full trial from the moment billing is switched on (the worker starts it within a minute, visit or not). An owner who doesn't sign in during that time comes back to a read-only studio. This is on purpose: otherwise a studio that never signs in would run workflows for free indefinitely.
- Then a subscription to Cloud Solo or Cloud Studio, monthly or yearly, through Polar. Every feature is on every plan.
- Without an active subscription the studio is **read-only**. The owner can sign in, open every record and export the data, but can't create, edit or send anything. Workflows and invoice reminders pause.
- Clients are never affected. Portal links, lead forms, booking pages, contracts to sign and invoices to pay keep working for a read-only studio, and what clients send in lands in the studio as usual.
- When the studio subscribes again, workflows pick up new events only. Events and waiting steps from the read-only period are skipped (the run log says so), so clients don't get a burst of late emails.

Subscription statuses `active`, `trialing` and `past_due` keep the studio writable. `past_due` stays writable while Polar retries the card; after that Polar ends the subscription. A subscription cancelled at the end of the period keeps working until that date.

## Why Polar?

Stripe isn't available to the operator in Israel. Polar acts as merchant of record: it sells the subscription, handles sales tax and VAT, and pays out. Studios' own Stripe accounts (for their clients' payments) are separate and unchanged.

## How do I set it up?

1. Create an organization in the [Polar sandbox](https://sandbox.polar.sh) first.
2. Create four recurring products: Cloud Solo monthly and yearly, Cloud Studio monthly and yearly. Set their prices in Polar; the app shows the prices from `src/lib/marketing/facts.ts`, so keep the two in step.
3. Create an organization access token and set `POLAR_ACCESS_TOKEN`.
4. Add a webhook endpoint at `https://<your cloud>/api/subscription/webhook`, format "Raw", with the `subscription.*` events. Set its secret as `POLAR_WEBHOOK_SECRET`.
5. Set the four `POLAR_PRODUCT_*` ids, and `POLAR_SERVER=sandbox`.
6. Pass these variables to both web and worker. The compose files in this repo are for self-hosting and don't list them; a cloud deployment sets them in its own configuration. Restart web and worker. Billing is on when every variable is set; until then cloud studios stay in the free preview.
7. When it works in the sandbox, repeat in production with `POLAR_SERVER=production`.

## How is a payment recorded?

- Checkout and the customer portal are Polar's hosted pages. The app never sees card details.
- The checkout carries the workspace id (`metadata.workspaceId` and `external_customer_id`).
- Only the signed webhook changes a subscription (`src/lib/subscription/subscriptions.ts`). The signature (Standard Webhooks, HMAC-SHA256 over id, timestamp and raw body, 5-minute tolerance) is checked first; a bad one gets 400.
- Each delivery id is applied once. An event older than the stored one is ignored, because Polar doesn't promise order. A late event about an ended subscription can't replace a newer active one.
- Events for unknown products or workspaces are logged and acknowledged with 200, so Polar stops retrying them.

## Where is it in the code?

- `src/lib/subscription/`: `config.ts` (env), `polar.ts` (API and signature), `access.ts` (trial, read-only, worker pause), `subscriptions.ts` (webhook).
- `requireWritableStudio()` in `src/lib/session.ts` guards every studio action that creates, changes or sends. Revoking portal access and disconnecting Stripe or Google Calendar stay open, since they only take access away.
- `/app/billing` (Plan page) and `src/app/(studio)/app/plan-actions.ts` (checkout and portal, owner only).
- E2E: `e2e/subscription.spec.ts` against `e2e/fake-polar.mjs`; see `e2e/README.md`.

## What are the known limits?

- Nothing reconciles with Polar. If a webhook is lost for good (Polar retries failed deliveries), the stored status stays as it was until the next event for that subscription.
- Two checkouts started in two tabs could create two subscriptions. Check in the sandbox whether Polar allows a second active subscription for the same customer, and refund the extra one if it happens.
- No email warns the owner before the trial ends; the studio shows the days left in a bar at the top.
