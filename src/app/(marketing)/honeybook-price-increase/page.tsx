import type { Metadata } from "next";
import {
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
import { HONEYBOOK_INCREASE, VENDORS } from "@/lib/marketing/facts";

export const metadata: Metadata = {
  title: "HoneyBook price increase (February 2025)",
  description:
    "On 4 February 2025 HoneyBook raised monthly prices: Starter $19 to $36, Essentials $39 to $59, Premium $79 to $129. Dated table, sources and options.",
};

const verdicts: Verdict[] = [
  {
    who: "Happy with HoneyBook, price is fine",
    pick: "Stay and bill yearly",
    why: "Yearly billing is $29, $49 or $109 a month instead of $36, $59 or $129.",
  },
  {
    who: "Only used Starter features",
    pick: "Compare Dubsado Starter or Moxie",
    why: "Dubsado Starter is $335 a year; Moxie Starter is $12 a month.",
  },
  {
    who: "Wants out of subscriptions",
    pick: "Clientoro self-hosted",
    why: "Free and open source, with automations and a scheduler included.",
  },
];

const faqs: Faq[] = [
  {
    q: "When did HoneyBook raise its prices?",
    a: "On 4 February 2025, according to third-party reports at the time.",
  },
  {
    q: "How much did HoneyBook's prices go up?",
    a: "Monthly prices went from $19 to $36 (Starter), $39 to $59 (Essentials) and $79 to $129 (Premium).",
  },
  {
    q: "Is there a cheaper alternative to HoneyBook?",
    a: "Yes. Dubsado Starter is $335 a year, Moxie starts at $12 a month, and Clientoro is free to self-host.",
  },
];

export default function HoneyBookPriceIncreasePage() {
  const pct = (b: number, a: number) => `${Math.round(((a - b) / b) * 100)}%`;
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <Lead
        title="The HoneyBook price increase"
        answer={[
          "On 4 February 2025 HoneyBook raised every plan: monthly Starter went from $19 to $36, Essentials from $39 to $59, and Premium from $79 to $129.",
          "Billed yearly, the plans now cost $29, $49 and $109 a month.",
        ]}
      />
      <Section title="Before and after">
        <div data-price-table className="-mx-6 overflow-x-auto px-6">
          <table className="w-full min-w-[28rem] border-collapse text-sm">
            <caption className="sr-only">
              HoneyBook monthly prices before and after {HONEYBOOK_INCREASE.date}
            </caption>
            <thead>
              <tr>
                {["Plan", "Before", "From 4 Feb 2025", "Change"].map((h) => (
                  <th
                    key={h}
                    className="border-b border-foreground/80 py-2 pr-6 text-left font-medium"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {HONEYBOOK_INCREASE.rows.map((r) => (
                <tr key={r.plan}>
                  <td className="border-b border-border py-3 pr-6 font-medium">{r.plan}</td>
                  <td className="type-data border-b border-border py-3 pr-6">${r.before}/mo</td>
                  <td className="type-data border-b border-border py-3 pr-6">${r.after}/mo</td>
                  <td className="type-data border-b border-border py-3 pr-6">
                    +{pct(r.before, r.after)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-prose text-sm text-muted-foreground">{HONEYBOOK_INCREASE.note}</p>
        <Sources sources={HONEYBOOK_INCREASE.sources} />
      </Section>
      <Section title="Prices today">
        <PlanTable vendor={VENDORS.honeybook} />
      </Section>
      <Section title="What to do about it">
        <Verdicts items={verdicts} />
        <div className="mt-8">
          <Prose>
            <p>
              Moving costs time whichever tool you choose. Export your contacts and projects as CSV
              first; that keeps your options open.
            </p>
          </Prose>
        </div>
      </Section>
      <Section title="Questions">
        <FaqList items={faqs} />
      </Section>
      <NextSteps />
    </>
  );
}
