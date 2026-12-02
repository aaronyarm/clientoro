# Invoices and payments

Clientoro sends invoices with a deposit and a balance (or one payment in full). Clients pay online by card, and by bank transfer where Stripe offers it for the studio's account. The money goes straight to the studio's own Stripe account. Clientoro takes no fee and never holds funds.

## How it works

- **Each studio uses its own Stripe account.** In **Invoices → Payment settings**, the studio pastes a Stripe secret key (`sk_…`) or a restricted key (`rk_…`). Clientoro checks the key with Stripe and stores it encrypted. It then registers a webhook endpoint on that account for this studio. The server itself needs no Stripe account.
- **Invoices.** An invoice starts from the project's accepted proposal. The deposit is a percentage (default 25%) due on the day the invoice is sent. The balance is due on a date you choose, by default two weeks before the event. Amounts are whole minor units, so the deposit and balance always add up to the total exactly. When sent, the invoice gets the next number (`INV-0001`, …) and its schedule is fixed.
- **Paying.** The client's private link shows the schedule with a Pay button for each payment that is due. It opens a Stripe Checkout page on the studio's account. Coming back from Checkout proves nothing: only the signed webhook marks a payment paid.
- **Webhooks.** Each studio has its own endpoint, `/api/stripe/webhook/<token>`. Every event is verified over the raw body with that studio's signing secret. The event id is stored in the same transaction as its effect, so a retried event changes nothing. Payments are also unique per Checkout Session, because `checkout.session.completed` and `checkout.session.async_payment_succeeded` are separate events for one payment.
- **Bank payments** arrive as "processing" and only count as paid when Stripe confirms them. If one fails, the payment is due again.
- **Status.** An invoice is _sent_, _deposit paid_ (partial) or _paid_. _Overdue_ takes priority over _deposit paid_: a client who paid the deposit but missed the balance date sees "overdue". _Void_ is only possible before any money has been received.
- **Reminders.** The worker checks open invoices every hour. It emails the client three days before a payment is due and every three days while it is overdue, at most five times, and never within three days of sending. Each reminder is claimed in the database before it is sent, so two workers never send it twice.
- **Late fee (optional).** A flat amount added once, as a new line and a new payment due that day, when a payment is a set number of days late.
- **Records.** Payments can't be deleted or have their amount changed (database triggers). Sent invoices can't be deleted. A second or mismatched payment is recorded, not applied, and shown in the timeline so the studio can refund it in Stripe.

## Setting it up (self-host)

1. Set `ENCRYPTION_KEY` in `.env` to 32 random bytes: `openssl rand -hex 32`. Back it up: without it the stored keys can't be read, and studios must reconnect.
2. Make sure `APP_URL` is the public HTTPS address of your server. Stripe must be able to reach `APP_URL/api/stripe/webhook/…`.
3. In the app, open **Invoices → Payment settings** and paste a key. Start with a test key (`sk_test_…`) and Stripe's test cards.

### Restricted keys

A restricted key needs write access to **Checkout Sessions** and **Webhook Endpoints**, and read access to **Account**. If the key can't create webhook endpoints, the settings page shows the URL and the events to add by hand in the Stripe dashboard. Then paste the endpoint's signing secret (`whsec_…`).

### Where Stripe isn't available

Stripe accounts exist in a limited list of countries. Payments are built behind a provider-neutral interface (`src/lib/payments/gateway.ts`), so other processors can be added. Until then, studios without Stripe can still send invoices with schedules, reminders and late fees, and take payment another way.

## Testing

Unit and integration tests use an in-memory gateway. The end-to-end test uses `e2e/fake-stripe.mjs`, a local stand-in for the Stripe API that the app reaches through `STRIPE_API_BASE`. It sends real signed webhooks. Real Stripe test mode has not been exercised by the automated tests.
