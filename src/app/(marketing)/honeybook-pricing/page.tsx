import type { Metadata } from "next";
import Link from "next/link";
import {
  Checked,
  FaqList,
  faqSchema,
  JsonLd,
  Lead,
  NextSteps,
  PlanTable,
  Prose,
  Section,
  Sources,
  Verdicts,
  type Faq,
  type Verdict,
} from "@/components/marketing/blocks";
import { HONEYBOOK_FEES, VENDORS } from "@/lib/marketing/facts";

export const metadata: Metadata = {
  title: "HoneyBook pricing: plans, fees and what each includes",
  description:
    "HoneyBook costs $36, $59 or $129 a month ($29, $49 or $109 billed yearly). Payment fees from 2.9% + 25¢ for cards and 1.5% for ACH. Dated table and sources.",
};

const verdicts: Verdict[] = [
  {
    who: "Solo, no automations needed",
    pick: "Starter",
    why: "$36 a month, or $29 billed yearly.",
  },
  {
    who: "Wants automations and the scheduler",
    pick: "Essentials",
    why: "$59 a month, or $49 billed yearly. Up to two team members.",
  },
  {
    who: "Team of three or more",
    pick: "Premium",
    why: "$129 a month, or $109 billed yearly, with unlimited team members.",
  },
  {
    who: "Wants all of it without a subscription",
    pick: "Clientoro self-hosted",
    why: "Free and open source, if you can run a Docker server.",
  },
];

const faqs: Faq[] = [
  {
    q: "How much does HoneyBook cost per month?",
    a: "Starter is $36, Essentials $59 and Premium $129 a month when billed monthly. Billed yearly, they are $29, $49 and $109 a month.",
  },
  {
    q: "Is HoneyBook free?",
    a: "No. Every HoneyBook plan is paid; its pricing page lists no free plan.",
  },
  {
    q: "What are HoneyBook's payment fees?",
    a: `HoneyBook's payments page lists card payments from ${HONEYBOOK_FEES.card} and ACH bank transfers at ${HONEYBOOK_FEES.ach}, on top of the subscription.`,
  },
  {
    q: "Which HoneyBook plan has automations?",
    a: "Essentials and Premium. Starter does not include automations or the scheduler.",
  },
];

export default function HoneyBookPricingPage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <Lead
        title="HoneyBook pricing"
        answer={[
          "HoneyBook costs $36, $59 or $129 a month billed monthly, or $29, $49 and $109 a month billed yearly.",
          `On top of that, client payments cost from ${HONEYBOOK_FEES.card} per card payment and ${HONEYBOOK_FEES.ach} per ACH bank payment.`,
        ]}
      />
      <Section title="Plans">
        <PlanTable vendor={VENDORS.honeybook} />
      </Section>
      <Section title="Payment fees">
        <Prose>
          <p>
            Cards: from <span className="type-data">{HONEYBOOK_FEES.card}</span> per payment. ACH
            bank transfers: <span className="type-data">{HONEYBOOK_FEES.ach}</span>. Instant deposit
            to your bank costs 1% extra, minimum $5.
          </p>
        </Prose>
        <Checked />
        <Sources sources={[HONEYBOOK_FEES.source]} />
      </Section>
      <Section title="Which plan fits">
        <Verdicts items={verdicts} />
      </Section>
      <Section title="Price history">
        <Prose>
          <p>
            HoneyBook raised every plan on 4 February 2025: Starter went from $19 to $36 a month.{" "}
            <Link href="/honeybook-price-increase" className="underline underline-offset-4">
              The full price increase
            </Link>
            .
          </p>
        </Prose>
      </Section>
      <Section title="Questions">
        <FaqList items={faqs} />
      </Section>
      <NextSteps />
    </>
  );
}
