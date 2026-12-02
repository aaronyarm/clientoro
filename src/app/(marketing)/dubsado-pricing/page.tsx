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
import { DUBSADO_INCREASE, VENDORS } from "@/lib/marketing/facts";

export const metadata: Metadata = {
  title: "Dubsado pricing: Starter and Premier plans",
  description:
    "Dubsado costs $335 a year (Starter) or $525 a year (Premier), reported as $35 and $55 monthly. Premier adds workflows and scheduling. Dated table and sources.",
};

const verdicts: Verdict[] = [
  {
    who: "Forms, proposals and invoices only",
    pick: "Starter",
    why: "$335 a year. No automated workflows or scheduler.",
  },
  {
    who: "Wants workflows and scheduling",
    pick: "Premier",
    why: "$525 a year.",
  },
  {
    who: "Wants workflows and scheduling without a subscription",
    pick: "Clientoro self-hosted",
    why: "Free and open source. Its workflows are simpler than Dubsado's.",
  },
];

const faqs: Faq[] = [
  {
    q: "How much does Dubsado cost?",
    a: "Starter is $335 a year and Premier $525 a year on Dubsado's pricing page. Third-party reports give the monthly prices as $35 and $55.",
  },
  {
    q: "Is Dubsado free?",
    a: "No. Dubsado offers a free trial of the Premier plan, then you choose a paid plan.",
  },
  {
    q: "Did Dubsado raise its prices?",
    a: "Yes, for new subscribers on 1 December 2025, according to third-party reports: Starter from $20 to $35 a month and Premier from $40 to $55.",
  },
  {
    q: "How many users does Dubsado include?",
    a: "Three extra users are included on both plans. Four to ten users add $25 a month.",
  },
];

export default function DubsadoPricingPage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <Lead
        title="Dubsado pricing"
        answer={[
          "Dubsado costs $335 a year for Starter and $525 a year for Premier; monthly billing is reported at $35 and $55.",
          "Premier is the plan with automated workflows and scheduling, and both plans include three extra users.",
        ]}
      />
      <Section title="Plans">
        <PlanTable vendor={VENDORS.dubsado} />
      </Section>
      <Section title="The December 2025 increase">
        <div data-price-table className="-mx-6 overflow-x-auto px-6">
          <table className="w-full min-w-[24rem] border-collapse text-sm">
            <caption className="sr-only">
              Dubsado monthly prices before and after {DUBSADO_INCREASE.date}
            </caption>
            <thead>
              <tr>
                {["Plan", "Before", "From 1 Dec 2025"].map((h) => (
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
              {DUBSADO_INCREASE.rows.map((r) => (
                <tr key={r.plan}>
                  <td className="border-b border-border py-3 pr-6 font-medium">{r.plan}</td>
                  <td className="type-data border-b border-border py-3 pr-6">${r.before}/mo</td>
                  <td className="type-data border-b border-border py-3 pr-6">${r.after}/mo</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 max-w-prose text-sm text-muted-foreground">{DUBSADO_INCREASE.note}</p>
        <Sources sources={DUBSADO_INCREASE.sources} />
      </Section>
      <Section title="Which plan fits">
        <Verdicts items={verdicts} />
        <div className="mt-8">
          <Prose>
            <p>Brands cost $10 a month each beyond the first.</p>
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
