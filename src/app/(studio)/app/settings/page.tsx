import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Section } from "@/components/studio/page-header";

export const metadata: Metadata = { title: "Settings" };

const items = [
  {
    href: "/app/settings/payments",
    title: "Payments",
    body: "Connect your own Stripe account so clients can pay deposits and balances by card.",
  },
  {
    href: "/app/billing",
    title: "Plan",
    body: "Which Clientoro plan this studio is on, and what it costs.",
  },
  {
    href: "/app/settings/export",
    title: "Export your data",
    body: "Download everything in this studio as one file: records as JSON, plus every file.",
  },
];

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <Section title="Studio">
        <ul className="max-w-2xl divide-y divide-border">
          {items.map((i) => (
            <li key={i.href} className="py-4">
              <Link href={i.href} className="font-medium hover:underline">
                {i.title}
              </Link>
              <p className="mt-1 text-sm text-muted-foreground">{i.body}</p>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
