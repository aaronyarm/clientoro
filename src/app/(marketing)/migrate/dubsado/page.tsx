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
  title: "How to switch from Dubsado to Clientoro",
  description:
    "Export your Dubsado contacts and projects as CSV, import them into Clientoro with a per-row report, and rebuild forms and workflows by hand or from PDFs.",
};

const steps: Step[] = [
  {
    name: "Export your contacts from Dubsado",
    text: "Dubsado's help centre describes exporting the contact list as CSV from the Contacts page, choosing which fields to include.",
  },
  {
    name: "Export your projects",
    text: "Dubsado's help centre describes exporting project data as CSV from the Projects page. The export follows the current view and filters, so clear them first.",
  },
  {
    name: "Save forms as PDFs",
    text: "Contracts, proposals and questionnaires don't export as data. Save the ones you use as PDFs.",
  },
  {
    name: "Import contacts into Clientoro",
    text: "In Clientoro, open Clients and choose Import. Pick Dubsado and Contacts, upload the CSV, check which column goes where, choose how dates are written (day first for UK, Australian and European files), then Import.",
  },
  {
    name: "Import projects",
    text: "Upload the project CSV the same way. Each project finds its client by email. Amounts paid become a note; invoices and payments are not imported.",
  },
  {
    name: "Check the report",
    text: "Every row is marked imported, needs review or skipped, with the reason.",
  },
  {
    name: "Rebuild forms and workflows",
    text: "Upload form PDFs and make templates from them, by hand or with Rebuild with AI if your server has an AI provider. Recreate workflows on the Workflows page: one trigger, then steps in order.",
  },
];

const verdicts: Verdict[] = [
  {
    who: "Simple workflows (send, wait, remind)",
    pick: "Rebuild them on the Workflows page",
    why: "Clientoro workflows are a trigger and a list of steps.",
  },
  {
    who: "Workflows that need conditions",
    pick: "Simplify first",
    why: "Clientoro workflows have no conditions yet: one trigger, then steps in order.",
  },
  {
    who: "More than one business name",
    pick: "One Clientoro studio for each",
    why: "Each Clientoro studio has one name; there is no way to run several from one studio yet.",
  },
];

const faqs: Faq[] = [
  {
    q: "How do I export my clients from Dubsado?",
    a: "Dubsado exports contacts as CSV from the Contacts page, where you choose the fields. Projects have their own CSV export.",
  },
  {
    q: "Can I move my Dubsado forms and workflows?",
    a: "Not as data. Forms and workflows are rebuilt by hand or via the PDF and optional AI path.",
  },
  {
    q: "Will my clients be emailed during the import?",
    a: "No. Importing never emails clients and never starts a workflow.",
  },
  {
    q: "Does the import move everything perfectly?",
    a: "No import is perfect. Column names depend on the fields you tick, so Clientoro guesses the matches, lets you change them, and reports every row.",
  },
];

export default function MigrateDubsadoPage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <JsonLd data={howToSchema("Switch from Dubsado to Clientoro", steps)} />
      <Lead
        title="Switching from Dubsado"
        answer={[
          "Export your contacts and projects from Dubsado as CSV and import them into Clientoro, which reports what happened to every row.",
          "Forms and workflows don't export, so you rebuild them by hand or from PDFs with the optional AI step.",
        ]}
      />
      <Section title="Step by step">
        <Steps steps={steps} />
        <Sources sources={[SOURCES.dubsadoImport, SOURCES.dubsadoProjectsExport]} />
      </Section>
      <Section title="What to expect">
        <Verdicts items={verdicts} />
        <div className="mt-8">
          <Prose>
            <p>
              The full guide is docs/migrate-dubsado.md in the repository. The PDF text goes to the
              AI provider only if your server has one configured.
            </p>
          </Prose>
        </div>
      </Section>
      <Section title="Prices compared">
        <ComparisonTable keys={["clientoro", "dubsado", "honeybook"]} />
      </Section>
      <Section title="Questions">
        <FaqList items={faqs} />
      </Section>
      <NextSteps />
    </>
  );
}
