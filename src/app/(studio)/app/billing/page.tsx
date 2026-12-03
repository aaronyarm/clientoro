import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { VENDORS, money } from "@/lib/marketing/facts";
import { requireStudioContext } from "@/lib/session";
import { getAccess, type Access } from "@/lib/subscription/access";
import { accessConfig } from "@/lib/subscription/config";
import { openPortalAction, startCheckoutAction } from "../plan-actions";

export const metadata: Metadata = { title: "Plan" };

const CLOUD_PLANS = {
  cloud_solo: VENDORS.clientoro.plans[1]!,
  cloud_studio: VENDORS.clientoro.plans[2]!,
};
const planName = (key: keyof typeof CLOUD_PLANS) =>
  CLOUD_PLANS[key].name.replace(" (proposed)", "");

const ERRORS: Record<string, string> = {
  owner: "Only the studio owner can change the plan.",
  provider: "The payment provider didn't answer. Nothing was charged. Try again in a minute.",
};

export default function BillingPage({ searchParams }: PageProps<"/app/billing">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <Billing searchParams={searchParams} />
    </Suspense>
  );
}

async function Billing({ searchParams }: Pick<PageProps<"/app/billing">, "searchParams">) {
  const { workspace, role } = await requireStudioContext();
  const params = await searchParams;
  const back = { href: "/app/settings", label: "Settings" };
  if (workspace.plan === "self_host") {
    return (
      <>
        <PageHeader back={back} title="Plan" />
        <Section title="Self-hosted">
          <p data-plan="self_host" className="max-w-prose leading-relaxed">
            This studio runs on your own server. Every feature is included and there is nothing to
            pay Clientoro. Updates come from the project&apos;s releases.
          </p>
          <p className="mt-3 max-w-prose text-sm text-muted-foreground">
            A hosted cloud is planned, for studios that would rather not run a server.{" "}
            <Link href="/pricing" className="underline underline-offset-4">
              See its proposed prices
            </Link>
            .
          </p>
        </Section>
      </>
    );
  }

  const config = accessConfig();
  if (!config.billingEnabled) return <Preview plan={workspace.plan} />;

  const access = await getAccess(getDb(), config, workspace.id);
  const date = (d: Date) =>
    new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: workspace.timezone }).format(d);
  const error = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  // After checkout the subscription is recorded when Polar's webhook arrives,
  // usually within seconds. Refresh a few times, then stop.
  const tries = Number(params.tries ?? 0) || 0;
  const waiting = params.checkout === "done" && access.state !== "subscribed";
  const refreshAgain = waiting && tries < 10;
  const isOwner = role === "owner";

  return (
    <>
      <PageHeader back={back} title="Plan" />
      {refreshAgain ? (
        <meta httpEquiv="refresh" content={`3;url=/app/billing?checkout=done&tries=${tries + 1}`} />
      ) : null}
      {error ? (
        <p role="alert" className="mb-8 max-w-prose border-l-2 border-destructive pl-3 text-sm">
          {error}
        </p>
      ) : null}
      <Section title="Your plan">
        <Status
          access={access}
          plan={planName(workspace.plan)}
          date={date}
          waiting={waiting ? (refreshAgain ? "checking" : "gave_up") : null}
        />
        {access.state === "subscribed" && isOwner ? (
          <form action={openPortalAction} className="mt-5">
            <Button type="submit" variant="outline">
              Manage subscription
            </Button>
          </form>
        ) : null}
      </Section>
      {access.state !== "subscribed" ? (
        <div className="mt-12">
          <Section title="Subscribe">
            <PlanChoice isOwner={isOwner} />
          </Section>
        </div>
      ) : null}
    </>
  );
}

function Status({
  access,
  plan,
  date,
  waiting,
}: {
  access: Access;
  plan: string;
  date: (d: Date) => string;
  waiting: "checking" | "gave_up" | null;
}) {
  if (waiting === "checking") {
    return (
      <p data-access="confirming" className="max-w-prose leading-relaxed">
        Waiting for Polar to confirm the subscription. This page refreshes by itself.
      </p>
    );
  }
  if (waiting === "gave_up") {
    return (
      <p data-access="confirming" className="max-w-prose leading-relaxed">
        Polar hasn&apos;t confirmed a subscription yet. If you completed the payment, reload this
        page in a minute; Polar also emails a receipt.
      </p>
    );
  }
  switch (access.state) {
    case "unlimited":
      return null;
    case "trial":
      return (
        <p data-access="trial" className="max-w-prose leading-relaxed">
          Free trial until <span className="type-data">{date(access.trialEndsAt)}</span>. Every
          feature is on. Subscribe before then to keep creating and sending; nothing is charged
          until you do.
        </p>
      );
    case "subscribed":
      return (
        <div data-access="subscribed" className="max-w-prose leading-relaxed">
          <p className="type-heading text-lg">{plan}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {access.status === "past_due"
              ? "The last payment failed. The payment provider is retrying; update your card under Manage subscription."
              : access.cancelAtPeriodEnd && access.currentPeriodEnd
                ? `Cancelled. Everything keeps working until ${date(access.currentPeriodEnd)}, then the studio becomes read-only.`
                : access.currentPeriodEnd
                  ? `Renews on ${date(access.currentPeriodEnd)}.`
                  : "Active."}
          </p>
        </div>
      );
    case "read_only":
      return (
        <div data-access="read_only" className="max-w-prose leading-relaxed">
          <p className="type-heading text-lg">Read-only</p>
          <p className="mt-1">
            {access.trialEndsAt
              ? "The free trial has ended and there is no active subscription."
              : "There is no active subscription."}{" "}
            You can still open every record and{" "}
            <Link href="/app/settings/export" className="underline underline-offset-4">
              export your data
            </Link>
            . Creating, editing and sending are paused, and so are workflows and invoice reminders.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            Your clients are not affected: their portal, contracts, invoices and payments keep
            working.
          </p>
        </div>
      );
  }
}

function PlanChoice({ isOwner }: { isOwner: boolean }) {
  return (
    <>
      <table className="w-full max-w-2xl text-sm">
        <thead>
          <tr className="border-b border-foreground/80 text-left">
            <th className="py-2 pr-4 font-medium">Plan</th>
            <th className="py-2 pr-4 font-medium">Monthly</th>
            <th className="py-2 font-medium">Yearly</th>
          </tr>
        </thead>
        <tbody>
          {(Object.keys(CLOUD_PLANS) as (keyof typeof CLOUD_PLANS)[]).map((key) => {
            const p = CLOUD_PLANS[key];
            return (
              <tr key={key} className="border-b border-border align-top">
                <td className="py-3 pr-4">
                  {planName(key)}
                  <p className="mt-0.5 text-muted-foreground">{p.includes}</p>
                </td>
                {(["month", "year"] as const).map((interval) => (
                  <td key={interval} className="py-3 pr-4">
                    <p className="type-data">
                      {interval === "month"
                        ? `${money(p.monthly)}/mo`
                        : p.annualTotal
                          ? `$${p.annualTotal}/yr`
                          : `${money(p.annualPerMonth)}/mo`}
                    </p>
                    {isOwner ? (
                      <form action={startCheckoutAction} className="mt-2">
                        <input type="hidden" name="plan" value={key} />
                        <input type="hidden" name="interval" value={interval} />
                        <Button
                          type="submit"
                          size="sm"
                          variant={interval === "year" ? "outline" : "default"}
                          aria-label={`Subscribe to ${planName(key)}, ${interval === "month" ? "monthly" : "yearly"}`}
                        >
                          Subscribe
                        </Button>
                      </form>
                    ) : null}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-4 max-w-prose text-sm text-muted-foreground">
        {isOwner
          ? "Every feature is on every plan. Payment is handled by Polar, which acts as the seller and adds any sales tax or VAT at checkout. The amount on the checkout page is what you pay."
          : "Only the studio owner can subscribe."}
      </p>
    </>
  );
}

/** The cloud before billing is set up: the M11 preview, nothing charged. */
function Preview({ plan }: { plan: keyof typeof CLOUD_PLANS }) {
  const current = CLOUD_PLANS[plan];
  return (
    <>
      <PageHeader
        back={{ href: "/app/settings", label: "Settings" }}
        title="Plan"
        description="The cloud is in preview. Nothing is charged, and prices are proposed, pending approval."
      />
      <Section title="Your plan">
        <p data-plan={plan} className="type-heading text-lg">
          {current.name}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{current.includes}</p>
      </Section>
      <div className="mt-12">
        <Section title="Cloud plans (proposed)">
          <table className="w-full max-w-2xl text-sm">
            <thead>
              <tr className="border-b border-foreground/80 text-left">
                <th className="py-2 pr-4 font-medium">Plan</th>
                <th className="py-2 pr-4 font-medium">Monthly</th>
                <th className="py-2 pr-4 font-medium">Yearly</th>
                <th className="py-2 font-medium">Includes</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(CLOUD_PLANS).map(([key, p]) => (
                <tr key={key} className={key === plan ? "bg-peach/45" : "border-b border-border"}>
                  <td className="py-2.5 pr-4">{p.name}</td>
                  <td className="type-data py-2.5 pr-4">{money(p.monthly)}</td>
                  <td className="type-data py-2.5 pr-4">
                    {p.annualTotal ? `$${p.annualTotal}` : money(p.annualPerMonth)}
                  </td>
                  <td className="py-2.5 text-muted-foreground">{p.includes}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4 max-w-prose text-sm text-muted-foreground">
            Every feature is on every plan. Billing isn&apos;t connected yet, so there is no card to
            add and the plan can&apos;t be changed here.
          </p>
        </Section>
      </div>
    </>
  );
}
