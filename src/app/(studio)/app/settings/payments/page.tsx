import type { Metadata } from "next";
import { Suspense } from "react";
import {
  connectStripeAction,
  disconnectStripeAction,
  saveWebhookSecretAction,
} from "../../billing-actions";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { CopyLink } from "@/components/studio/copy-link";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { WEBHOOK_EVENTS } from "@/lib/payments/gateway";
import { paymentSetup } from "@/lib/billing/server";
import { publicUrl } from "@/lib/public-url";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Payments" };

export default function PaymentsSettingsPage() {
  return (
    <Suspense fallback={<LoadingText />}>
      <PaymentsSettings />
    </Suspense>
  );
}

async function PaymentsSettings() {
  const { workspace } = await requireStudioContext();
  const setup = await paymentSetup(workspace.id);
  const webhookUrl = setup.webhookToken
    ? publicUrl(`/api/stripe/webhook/${setup.webhookToken}`)
    : null;

  return (
    <>
      <PageHeader
        back={{ href: "/app/invoices", label: "Invoices" }}
        title="Payments"
        description="Clients pay deposits and balances by card, and by bank transfer where Stripe offers it. Payments go straight to your own Stripe account. Clientoro takes no fee."
      />
      <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
        <Section title="Your Stripe account">
          {!setup.configured ? (
            <div className="max-w-xl space-y-3 text-sm leading-relaxed">
              <p>
                This server can&apos;t store payment keys yet. Whoever runs it needs to set{" "}
                <span className="type-data text-xs">ENCRYPTION_KEY</span> (see{" "}
                <span className="type-data text-xs">.env.example</span>).
              </p>
              <p className="text-muted-foreground">
                Until then, invoices still work and clients see how much is due.
              </p>
            </div>
          ) : setup.state === "ready" ? (
            <div className="max-w-xl space-y-6">
              <p className="flex items-center gap-3 text-sm">
                <span aria-hidden className="size-2.5 bg-indigo" />
                Connected{setup.livemode ? "" : " in test mode"}. Clients can pay your invoices
                online.
              </p>
              {!setup.livemode && (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Test mode takes no real money. Use Stripe&apos;s test cards to try a payment, then
                  connect your live key when you&apos;re ready.
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                <ConfirmAction
                  trigger={<Button variant="outline">Disconnect</Button>}
                  title="Disconnect Stripe?"
                  description="Clients won't be able to pay invoices online until you connect again. Your Stripe account and its payments are not affected. Clientoro deletes the webhook it created and forgets your key."
                  confirmLabel="Disconnect"
                  pendingLabel="Disconnecting…"
                  cancelLabel="Stay connected"
                  destructive
                  action={disconnectStripeAction}
                />
              </div>
              <ConnectForm label="Replace the key" />
            </div>
          ) : setup.state === "needs_webhook" && webhookUrl ? (
            <div className="max-w-xl space-y-6 text-sm leading-relaxed">
              <p>
                Your key works, but Clientoro couldn&apos;t add the webhook for you (the key may not
                have permission). Add it in Stripe so payments mark your invoices paid:
              </p>
              <ol className="list-decimal space-y-2 pl-5">
                <li>
                  In the Stripe dashboard, open Developers, then Webhooks, and add an endpoint.
                </li>
                <li>Use this URL and select these events:</li>
              </ol>
              <CopyLink url={webhookUrl} label="Webhook URL" />
              <ul className="type-data space-y-1 text-xs text-muted-foreground">
                {WEBHOOK_EVENTS.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              <ActionForm action={saveWebhookSecretAction} className="space-y-4">
                <Field
                  name="webhookSecret"
                  label="Signing secret"
                  autoComplete="off"
                  placeholder="whsec_…"
                  hint="Shown on the endpoint's page in Stripe after you create it."
                />
                <SubmitButton pendingLabel="Saving…">Save and finish</SubmitButton>
              </ActionForm>
            </div>
          ) : (
            <div className="max-w-xl space-y-6 text-sm leading-relaxed">
              <p>
                Paste a secret key from your Stripe dashboard (Developers, then API keys). Clientoro
                checks it with Stripe, stores it encrypted, and adds a webhook so payments update
                your invoices. Start with a test key (sk_test_…) to try it.
              </p>
              <ConnectForm label="Connect Stripe" />
            </div>
          )}
        </Section>
        <aside className="space-y-10">
          <Section title="Fees">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Stripe charges its standard processing fees on each payment. Clientoro adds nothing.
            </p>
          </Section>
          <Section title="Restricted keys">
            <p className="text-sm leading-relaxed text-muted-foreground">
              You can use a restricted key (rk_…) instead of your secret key. Give it write access
              to Checkout Sessions and Webhook Endpoints, and read access to Account.
            </p>
          </Section>
        </aside>
      </div>
    </>
  );
}

function ConnectForm({ label }: { label: string }) {
  return (
    <ActionForm action={connectStripeAction} className="space-y-4">
      <Field
        name="secretKey"
        label="Stripe secret key"
        type="password"
        autoComplete="off"
        required
        placeholder="sk_test_…"
      />
      <SubmitButton pendingLabel="Checking with Stripe…">{label}</SubmitButton>
    </ActionForm>
  );
}
