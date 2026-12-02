import type { Metadata } from "next";
import {
  ComparisonTable,
  FaqList,
  faqSchema,
  howToSchema,
  JsonLd,
  Lead,
  NextSteps,
  Prose,
  Section,
  Sources,
  Steps,
  Verdicts,
  type Faq,
  type Step,
  type Verdict,
} from "@/components/marketing/blocks";
import { SOURCES } from "@/lib/marketing/facts";

export const metadata: Metadata = {
  title: "How to move from HoneyBook to Clientoro",
  description:
    "Export your HoneyBook contacts and projects as CSV, import them into Clientoro with a report for every row, and bring contracts over as PDFs.",
};

const steps: Step[] = [
  {
    name: "Export your contacts from HoneyBook",
    text: "HoneyBook's help centre describes downloading your contacts list as a spreadsheet (CSV) from the Contacts page. It holds names, emails, phone numbers, addresses and notes.",
  },
  {
    name: "Export your projects and payments",
    text: "HoneyBook exports projects and payments through its reports. Download them as CSV.",
  },
  {
    name: "Save contracts, proposals and questionnaires as PDFs",
    text: "HoneyBook contracts come out as PDFs only. Save each one you want to keep.",
  },
  {
    name: "Import contacts into Clientoro",
    text: "In Clientoro, open Clients and choose Import. Pick HoneyBook and Contacts, upload the CSV, check which column goes where, choose how dates are written (month first for US files), then Import.",
  },
  {
    name: "Import projects",
    text: "Upload the projects CSV the same way. Each project finds its client by email. Totals and amounts paid become a note on the project; invoices and payments are not imported.",
  },
  {
    name: "Check the report",
    text: "Every row is marked imported, needs review (with what to check) or skipped (with why). Fix the rows that need a look.",
  },
  {
    name: "Upload your PDFs",
    text: "Upload each PDF and keep it on its client. Make a template from its text yourself, or use Rebuild with AI if your server has an AI provider set up.",
  },
];

const verdicts: Verdict[] = [
  {
    who: "A few dozen clients and simple projects",
    pick: "Import the CSVs",
    why: "Contacts and projects come across with a report, and importing twice is safe.",
  },
  {
    who: "Lots of contracts and questionnaires",
    pick: "Rebuild the ones you use",
    why: "Each PDF can become a template, by hand or with the optional AI step. Check every one against the original.",
  },
  {
    who: "Open invoices and payment plans",
    pick: "Recreate them in Clientoro",
    why: "Payments aren't imported. Totals land in a note so you can invoice what is still owed.",
  },
];

const faqs: Faq[] = [
  {
    q: "Can I export my data from HoneyBook?",
    a: "Yes. HoneyBook exports contacts as CSV and projects and payments through its reports. Contracts are available as PDFs only.",
  },
  {
    q: "Will my clients get emails during the import?",
    a: "No. Importing never emails clients and never starts a workflow.",
  },
  {
    q: "Does the import move everything perfectly?",
    a: "No import is perfect. HoneyBook doesn't publish its export column names, so Clientoro guesses the matches and lets you change each one, then reports every row as imported, needs review or skipped.",
  },
  {
    q: "What does the AI step send, and to whom?",
    a: "Only if your server has an AI provider configured (AI_BASE_URL, AI_API_KEY and AI_MODEL), Rebuild with AI sends the PDF's text to that provider. Without it, you make templates from the text yourself.",
  },
  {
    q: "How big can the files be?",
    a: "CSV files up to 2 MB and 5,000 rows; PDFs up to 10 MB, with text read from the first 60 pages.",
  },
];

export default function MigrateHoneyBookPage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <JsonLd data={howToSchema("Move from HoneyBook to Clientoro", steps)} />
      <Lead
        title="Moving from HoneyBook"
        answer={[
          "Export your contacts and projects from HoneyBook as CSV, import them into Clientoro, and check the report it gives for every row.",
          "Contracts come out of HoneyBook as PDFs only, so you upload them and turn the ones you use into templates.",
        ]}
      />
      <Section title="Step by step">
        <Steps steps={steps} />
        <Sources sources={[SOURCES.honeybookContactsExport]} />
      </Section>
      <Section title="What to expect">
        <Verdicts items={verdicts} />
        <div className="mt-8">
          <Prose>
            <p>
              The full guide, with what happens to each column, is docs/migrate-honeybook.md in the
              repository.
            </p>
          </Prose>
        </div>
      </Section>
      <Section title="Prices compared">
        <ComparisonTable keys={["clientoro", "honeybook", "dubsado"]} />
      </Section>
      <Section title="Questions">
        <FaqList items={faqs} />
      </Section>
      <NextSteps />
    </>
  );
}
