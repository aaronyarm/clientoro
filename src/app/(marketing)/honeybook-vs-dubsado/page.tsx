import type { Metadata } from "next";
import {
  ComparisonTable,
  FaqList,
  faqSchema,
  JsonLd,
  Lead,
  NextSteps,
  PlanTable,
  Section,
  Verdicts,
  type Faq,
  type Verdict,
} from "@/components/marketing/blocks";
import { VENDORS } from "@/lib/marketing/facts";

export const metadata: Metadata = {
  title: "HoneyBook vs Dubsado: prices and differences",
  description:
    "HoneyBook vs Dubsado compared on price, plans, automations, users and payments, with a dated price table and a third, open-source option.",
};

const verdicts: Verdict[] = [
  {
    who: "Solo, wants it simple, based in the US, Canada, the UK or Australia",
    pick: "HoneyBook",
    why: "It processes card and ACH payments itself, and e-signatures are on every plan. Starter is $36 a month.",
  },
  {
    who: "Wants automations at the lowest list price",
    pick: "Dubsado",
    why: "Premier, with automated workflows and scheduling, is $525 a year; HoneyBook Essentials is $588 a year billed yearly.",
  },
  {
    who: "Team of three",
    pick: "Dubsado",
    why: "Both Dubsado plans include three extra users; HoneyBook's Essentials allows two team members.",
  },
  {
    who: "Wants neither subscription, or works outside HoneyBook's countries",
    pick: "Clientoro",
    why: "Open source and free to self-host, with automations and a scheduler included.",
  },
];

const faqs: Faq[] = [
  {
    q: "Which is cheaper, HoneyBook or Dubsado?",
    a: "Dubsado, by list price. Dubsado Starter is $335 a year; HoneyBook Starter is $29 a month billed yearly ($348). With automations, Dubsado Premier is $525 a year and HoneyBook Essentials $49 a month billed yearly ($588).",
  },
  {
    q: "Do HoneyBook and Dubsado both raise prices?",
    a: "Both did recently. HoneyBook raised all plans on 4 February 2025. Dubsado raised prices for new subscribers on 1 December 2025, according to third-party reports.",
  },
  {
    q: "Which plan has automations on each?",
    a: "HoneyBook Essentials ($59 a month, or $49 billed yearly) and Dubsado Premier ($55 a month, or $525 a year). Neither cheapest plan has them.",
  },
];

export default function HoneyBookVsDubsadoPage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <Lead
        title="HoneyBook vs Dubsado"
        answer={[
          "HoneyBook starts at $36 a month and processes client payments itself; Dubsado starts at $335 a year and is cheaper at list price.",
          "Both keep automations and the scheduler off their cheapest plan: HoneyBook from $59 a month, Dubsado from $55 a month or $525 a year.",
        ]}
      />
      <Section title="Plans and prices">
        <div className="space-y-12">
          <div>
            <h3 className="type-heading mb-3">HoneyBook</h3>
            <PlanTable vendor={VENDORS.honeybook} />
          </div>
          <div>
            <h3 className="type-heading mb-3">Dubsado</h3>
            <PlanTable vendor={VENDORS.dubsado} />
          </div>
        </div>
      </Section>
      <Section title="Who should pick which">
        <Verdicts items={verdicts} />
      </Section>
      <Section title="With the alternatives">
        <ComparisonTable />
      </Section>
      <Section title="Questions">
        <FaqList items={faqs} />
      </Section>
      <NextSteps />
    </>
  );
}
