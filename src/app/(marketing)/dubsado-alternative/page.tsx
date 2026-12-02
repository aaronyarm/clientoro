import type { Metadata } from "next";
import {
  ComparisonTable,
  FaqList,
  faqSchema,
  JsonLd,
  Lead,
  NextSteps,
  Prose,
  Section,
  Verdicts,
  type Faq,
  type Verdict,
} from "@/components/marketing/blocks";

export const metadata: Metadata = {
  title: "Open-source Dubsado alternative",
  description:
    "Clientoro is a free, open-source Dubsado alternative: forms, proposals, contracts with e-sign, invoices, workflows and a client portal, self-hosted with Docker.",
};

const verdicts: Verdict[] = [
  {
    who: "Studio with complex Dubsado workflows",
    pick: "Stay on Dubsado for now",
    why: "Clientoro's workflows are simple step lists without branches. Rebuilding a large setup takes time.",
  },
  {
    who: "Starter-plan user who wants the scheduler and automations",
    pick: "Clientoro",
    why: "Dubsado puts them on Premier ($55 a month). Clientoro includes them in the free self-hosted version.",
  },
  {
    who: "Team of four or more",
    pick: "Clientoro self-hosted",
    why: "Dubsado charges from $25 a month for users beyond the included three. Self-hosting has no per-user price.",
  },
  {
    who: "Anyone who wants a hosted service today",
    pick: "Dubsado",
    why: "Clientoro's cloud is not open yet.",
  },
];

const faqs: Faq[] = [
  {
    q: "Is there a free Dubsado alternative?",
    a: "Yes. Clientoro is open source and free to self-host with every feature, including workflows and booking links.",
  },
  {
    q: "Can I import my Dubsado clients?",
    a: "Yes. Export contacts from Dubsado as CSV and upload them. Forms and workflows don't export, so you rebuild them by hand, or upload forms as PDFs and use the optional AI step to draft them.",
  },
  {
    q: "Does Clientoro work with Stripe?",
    a: "Yes. Each studio connects its own Stripe account. Clientoro adds no fee.",
  },
];

export default function DubsadoAlternativePage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <Lead
        title="An open-source Dubsado alternative"
        answer={[
          "Clientoro covers the Dubsado client flow (lead forms, proposals, contracts with e-signature, invoices, questionnaires, scheduling and workflows) and is free to self-host.",
          "Dubsado costs $335 a year for Starter and $525 for Premier, the plan with automations and scheduling; Clientoro has both in every version.",
        ]}
      />
      <Section title="Prices side by side">
        <ComparisonTable keys={["clientoro", "dubsado", "honeybook"]} />
      </Section>
      <Section title="Which should you pick?">
        <Verdicts items={verdicts} />
      </Section>
      <Section title="What you give up">
        <Prose>
          <p>
            Clientoro&apos;s workflows run steps in order (send a proposal, wait, send a reminder)
            without conditions, and there are no multiple brands yet.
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
