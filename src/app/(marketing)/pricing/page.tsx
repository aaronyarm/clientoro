import type { Metadata } from "next";
import Link from "next/link";
import {
  ComparisonTable,
  FaqList,
  faqSchema,
  JsonLd,
  Lead,
  PlanTable,
  Prose,
  Section,
  Verdicts,
  type Faq,
  type Verdict,
} from "@/components/marketing/blocks";
import { VENDORS } from "@/lib/marketing/facts";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Clientoro is free to self-host with every feature. Proposed cloud prices: Solo $12 a month, Studio $29 a month. No fee on client payments.",
};

const verdicts: Verdict[] = [
  {
    who: "Comfortable running a Docker server",
    pick: "Self-host",
    why: "Free, every feature, your data on your server.",
  },
  {
    who: "Solo, wants it hosted",
    pick: "Cloud Solo when it opens",
    why: "Proposed at $12 a month or $120 a year.",
  },
  {
    who: "Studio with a small team",
    pick: "Cloud Studio when it opens",
    why: "Proposed at $29 a month or $290 a year, for up to five users.",
  },
];

const faqs: Faq[] = [
  {
    q: "Is Clientoro free?",
    a: "Yes, when you host it yourself. The self-hosted version is open source under AGPL-3.0 and includes every feature.",
  },
  {
    q: "How much will the Clientoro cloud cost?",
    a: "The proposed prices are $12 a month for Solo and $29 a month for Studio (up to five users). They are not final, and the cloud is not open yet.",
  },
  {
    q: "Does Clientoro charge a fee on payments?",
    a: "No. Clients pay into your own Stripe account. You pay Stripe's fees only.",
  },
  {
    q: "Are any features held back for paid plans?",
    a: "No. Every feature is in the free self-hosted version. The cloud charges for hosting, email delivery and, later, SMS and custom domains.",
  },
];

export default function PricingPage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <Lead
        title="Pricing"
        answer={[
          "Clientoro is free to self-host, with every feature and no fee on client payments.",
          "A hosted cloud is planned at a proposed $12 a month for Solo and $29 a month for Studio; it is not open yet.",
        ]}
      />
      <Section title="Plans">
        <PlanTable vendor={VENDORS.clientoro} />
      </Section>
      <Section title="Which fits">
        <Verdicts items={verdicts} />
        <div className="mt-8">
          <Prose>
            <p>
              Self-hosting needs a server you look after, with backups.{" "}
              <Link href="/self-hosted" className="underline underline-offset-4">
                What self-hosting involves
              </Link>
              .
            </p>
          </Prose>
        </div>
      </Section>
      <Section title="Compared">
        <ComparisonTable />
      </Section>
      <Section title="Questions">
        <FaqList items={faqs} />
      </Section>
    </>
  );
}
