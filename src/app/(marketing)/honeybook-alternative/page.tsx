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
  title: "Open-source HoneyBook alternative",
  description:
    "Clientoro is a free, open-source HoneyBook alternative you can self-host: inquiries, proposals, e-sign contracts, invoices with deposits and a client portal.",
};

const verdicts: Verdict[] = [
  {
    who: "Solo photographer in the US, happy with HoneyBook",
    pick: "Stay on HoneyBook",
    why: "If it works and the price is fine, moving costs time, and HoneyBook is hosted for you.",
  },
  {
    who: "Photographer or wedding pro outside the US, Canada, the UK and Australia",
    pick: "Clientoro",
    why: "HoneyBook sells in four countries. You can run Clientoro anywhere, and take card payments wherever Stripe is available.",
  },
  {
    who: "Small studio that wants automations without the $59 plan",
    pick: "Clientoro",
    why: "Workflows and booking links are in every version, including free self-hosting.",
  },
  {
    who: "Anyone who wants a hosted service today",
    pick: "A hosted tool such as HoneyBook",
    why: "Clientoro's cloud is not open yet, and it has no SMS or phone app.",
  },
];

const faqs: Faq[] = [
  {
    q: "Is there a free alternative to HoneyBook?",
    a: "Yes. Clientoro is free to self-host with every feature. You need a server with Docker. A paid hosted version is planned at a proposed $12 a month.",
  },
  {
    q: "Can I move my clients from HoneyBook to Clientoro?",
    a: "Yes, contacts and projects. Export them from HoneyBook as CSV and upload them to Clientoro's importer, which reports what came over and what needs a look. Contracts come over as PDFs only; you can turn them into templates by hand or with an optional AI step.",
  },
  {
    q: "Does Clientoro take a cut of payments?",
    a: "No. Clients pay through your own Stripe account, so you pay Stripe's fees and nothing to Clientoro.",
  },
  {
    q: "Are Clientoro contracts legally binding?",
    a: "Clientoro records a simple electronic signature with an audit trail, which many countries accept for ordinary service contracts. It is not a qualified signature, and some documents need more. Ask a lawyer where you work if you are unsure.",
  },
];

export default function HoneyBookAlternativePage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <Lead
        title="An open-source HoneyBook alternative"
        answer={[
          "Clientoro does the HoneyBook job (inquiry, proposal, contract with e-signature, invoice with deposit, client portal) and is free to self-host with every feature.",
          "HoneyBook starts at $36 a month and puts automations and the scheduler on its $59 plan; Clientoro includes both everywhere.",
        ]}
      />
      <Section title="Prices side by side">
        <ComparisonTable keys={["clientoro", "honeybook", "dubsado"]} />
      </Section>
      <Section title="Which should you pick?">
        <Verdicts items={verdicts} />
      </Section>
      <Section title="What you give up">
        <Prose>
          <p>
            Clientoro is young. It has no phone app, no SMS, no bookkeeping integrations and no
            hosted cloud yet. If you self-host, you look after the server and backups.
          </p>
          <p>
            In return you own the data, in an open Postgres database, and nothing is locked behind a
            higher plan.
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
