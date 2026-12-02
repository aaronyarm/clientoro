import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { VENDORS, money } from "@/lib/marketing/facts";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Plan" };

const CLOUD_PLANS = {
  cloud_solo: VENDORS.clientoro.plans[1]!,
  cloud_studio: VENDORS.clientoro.plans[2]!,
};

export default function BillingPage() {
  return (
    <Suspense fallback={<LoadingText />}>
      <Billing />
    </Suspense>
  );
}

async function Billing() {
  const { workspace } = await requireStudioContext();
  if (workspace.plan === "self_host") {
    return (
      <>
        <PageHeader back={{ href: "/app/settings", label: "Settings" }} title="Plan" />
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
  const current = CLOUD_PLANS[workspace.plan];
  return (
    <>
      <PageHeader
        back={{ href: "/app/settings", label: "Settings" }}
        title="Plan"
        description="The cloud is in preview. Nothing is charged, and prices are proposed, pending approval."
      />
      <Section title="Your plan">
        <p data-plan={workspace.plan} className="type-heading text-lg">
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
                <tr
                  key={key}
                  className={key === workspace.plan ? "bg-peach/45" : "border-b border-border"}
                >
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
