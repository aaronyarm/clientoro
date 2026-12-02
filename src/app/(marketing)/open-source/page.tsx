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
import { REPO_URL } from "@/lib/marketing/facts";

export const metadata: Metadata = {
  title: "Open-source HoneyBook and Dubsado alternative",
  description:
    "Clientoro is open source under AGPL-3.0: client management for photographers and service businesses that you can read, change and host yourself.",
};

const verdicts: Verdict[] = [
  {
    who: "Wants to own the data",
    pick: "Clientoro",
    why: "Everything lives in your own Postgres database, in plain tables.",
  },
  {
    who: "Developer or agency building for clients",
    pick: "Clientoro",
    why: "Read the code, change it, run it. Share your changes if you offer it as a service (AGPL).",
  },
  {
    who: "Wants no technical work at all",
    pick: "A hosted tool",
    why: "Clientoro's own cloud is not open yet; until then, HoneyBook or Dubsado are hosted for you.",
  },
];

const faqs: Faq[] = [
  {
    q: "Is there an open-source HoneyBook alternative?",
    a: "Yes. Clientoro is an open-source client management app covering inquiries, proposals, contracts with e-signature, invoices and a client portal, licensed under AGPL-3.0.",
  },
  {
    q: "What does AGPL-3.0 mean for me?",
    a: "You can use, change and self-host Clientoro for free, including for your business. If you change it and let other people use it over a network, you must share your changed source code under the same licence.",
  },
  {
    q: "Why do contributors sign a CLA?",
    a: "The contributor licence agreement lets the project owner offer the code under other licences later, for example to fund the cloud. The open-source licence of released code does not change.",
  },
];

export default function OpenSourcePage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <Lead
        title="Open source, every feature"
        answer={[
          "Clientoro is an open-source HoneyBook and Dubsado alternative, licensed under AGPL-3.0, so anyone can read, run and change the code.",
          "The self-hosted version has every feature; nothing is held back for a paid edition.",
        ]}
      />
      <Section title="What open source means here">
        <Prose>
          <p>
            The code, the database schema and the Docker setup are public. Your data stays in an
            ordinary Postgres database you can query, back up and move.
          </p>
          <p>
            The source code will live at{" "}
            <a href={REPO_URL} className="underline underline-offset-4">
              {REPO_URL.replace("https://", "")}
            </a>
            .
          </p>
        </Prose>
      </Section>
      <Section title="Prices compared">
        <ComparisonTable />
      </Section>
      <Section title="Is it right for you?">
        <Verdicts items={verdicts} />
      </Section>
      <Section title="Questions">
        <FaqList items={faqs} />
      </Section>
      <NextSteps />
    </>
  );
}
