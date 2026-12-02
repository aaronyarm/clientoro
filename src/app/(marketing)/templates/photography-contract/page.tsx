import type { Metadata } from "next";
import Link from "next/link";
import {
  ComparisonTable,
  FaqList,
  faqSchema,
  JsonLd,
  Lead,
  Prose,
  Section,
  Verdicts,
  type Faq,
  type Verdict,
} from "@/components/marketing/blocks";
import { Button } from "@/components/ui/button";
import {
  DISCLAIMER,
  downloadSections,
  TEMPLATE_VERSION,
} from "@/lib/templates/photography-contract";

export const metadata: Metadata = {
  title: "Free photography contract template (DOCX and PDF)",
  description:
    "A free photography contract template for weddings and portraits, as DOCX or PDF, or ready to use in Clientoro. A starting point to have a lawyer review.",
};

const verdicts: Verdict[] = [
  {
    who: "Starting out, no contract yet",
    pick: "Download it and have it reviewed",
    why: "It covers the usual ground; a lawyer where you work makes it fit your law.",
  },
  {
    who: "Already have a lawyer-written contract",
    pick: "Keep yours",
    why: "Use this only to check you haven't missed a topic.",
  },
  {
    who: "Want clients to sign online",
    pick: "Use it in Clientoro",
    why: "Add it as a template, fill in the brackets, and send it from a project for a simple electronic signature.",
  },
];

const faqs: Faq[] = [
  {
    q: "Is this photography contract free?",
    a: "Yes. Download it as DOCX or PDF, change it and use it. No email address needed.",
  },
  {
    q: "Is it legally binding?",
    a: "We can't promise that. It is a starting point, not legal advice, and laws differ between countries and states. Have a lawyer where you work review it before use.",
  },
  {
    q: "What does it cover?",
    a: "Parties, coverage, fee and retainer, cancellation and date changes, image delivery, copyright and personal use, the day itself, liability and governing law.",
  },
  {
    q: "How do I use it in Clientoro?",
    a: "In your studio, open Import and choose Add the photography contract under Contract templates. Fill in the bracketed parts, then pick it next to New contract on a project. Client name, event and fee fill in automatically.",
  },
];

export default function PhotographyContractPage() {
  const sections = downloadSections();
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <Lead
        title="Free photography contract template"
        answer={[
          "A plain-English contract for wedding and portrait photographers, free as DOCX or PDF, or ready to send for e-signature in Clientoro.",
          "It is a starting point, not legal advice: have a lawyer where you work review it before you use it.",
        ]}
      />
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Button asChild size="lg">
          <a href="/downloads/photography-contract.docx" download>
            Download DOCX
          </a>
        </Button>
        <Button asChild size="lg" variant="outline">
          <a href="/downloads/photography-contract.pdf" download>
            Download PDF
          </a>
        </Button>
        <Button asChild size="lg" variant="ghost">
          <Link href="/app/import#section-contract-templates">Use in Clientoro</Link>
        </Button>
      </div>
      <p data-disclaimer className="mt-4 max-w-prose border-l-2 border-peach pl-4 text-sm">
        {DISCLAIMER}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Version{" "}
        <time dateTime={TEMPLATE_VERSION} className="type-data">
          {TEMPLATE_VERSION}
        </time>
        . &ldquo;Use in Clientoro&rdquo; needs a Clientoro studio: self-host it free; the cloud is
        not open yet.
      </p>

      <Section title="What's inside">
        <div className="max-w-prose space-y-6">
          {sections.map((s) => (
            <div key={s.heading}>
              <h3 className="font-medium">{s.heading}</h3>
              {s.paragraphs.map((p) => (
                <p key={p} className="mt-2 leading-relaxed text-muted-foreground">
                  {p}
                </p>
              ))}
            </div>
          ))}
        </div>
      </Section>
      <Section title="Who it's for">
        <Verdicts items={verdicts} />
      </Section>
      <Section title="Send it for signature">
        <Prose>
          <p>
            In Clientoro a contract goes out from the project, the client signs in the browser, and
            you both get the signed PDF with its audit trail. It is a{" "}
            <Link href="/e-signatures" className="underline underline-offset-4">
              simple electronic signature
            </Link>
            .
          </p>
        </Prose>
        <div className="mt-8">
          <ComparisonTable keys={["clientoro", "honeybook", "dubsado"]} />
        </div>
      </Section>
      <Section title="Questions">
        <FaqList items={faqs} />
      </Section>
    </>
  );
}
