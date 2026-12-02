import type { Metadata } from "next";
import Link from "next/link";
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
  title: "CRM for photographers: open-source and free to self-host",
  description:
    "Clientoro is an open-source CRM for wedding and portrait photographers: inquiry forms, proposals, contracts with e-sign, deposits, questionnaires, booking links and a client portal.",
};

const flow: { title: string; body: string }[] = [
  {
    title: "Inquiry form on your site",
    body: "Couples pick a date and tell you about the day. Each inquiry lands in your pipeline.",
  },
  {
    title: "Proposal with your packages",
    body: "Full day, half day, engagement shoot: build packages once and send a proposal the client accepts online.",
  },
  {
    title: "Contract signed online",
    body: "Start from your own wording or the free photography contract. The client signs in the browser; you both get the PDF.",
  },
  {
    title: "Retainer and balance",
    body: "The invoice splits into a deposit and a balance due before the day, paid by card to your own Stripe account.",
  },
  {
    title: "Questionnaire before the day",
    body: "Timeline, key people, group shots. Questions can show or hide based on earlier answers.",
  },
  {
    title: "Calls and sessions",
    body: "A booking link for intro calls or portrait sessions, with optional Google Calendar busy times.",
  },
];

const verdicts: Verdict[] = [
  {
    who: "Wedding photographer, 20 to 40 weddings a year",
    pick: "Clientoro",
    why: "The whole inquiry-to-deposit flow, with automations, on the free self-hosted version.",
  },
  {
    who: "Needs galleries and print sales in the same tool",
    pick: "Keep a gallery service",
    why: "Clientoro has no gallery delivery or print store. Share gallery links in the portal or by message.",
  },
  {
    who: "Photographer outside the US, Canada, the UK and Australia",
    pick: "Clientoro, if you work in US dollars",
    why: "Run it anywhere and take card payments wherever Stripe is available. New studios start in US dollars, with no screen to change the currency yet.",
  },
  {
    who: "Wants a phone app",
    pick: "Not Clientoro yet",
    why: "It works in a phone browser, but there is no app.",
  },
];

const faqs: Faq[] = [
  {
    q: "What is the best free CRM for photographers?",
    a: "Clientoro is free when you host it yourself and covers inquiries, proposals, contracts with e-signature, deposits, questionnaires and booking links. It has no gallery delivery.",
  },
  {
    q: "Is there a HoneyBook alternative for photographers?",
    a: "Yes. Clientoro covers the same client flow, imports HoneyBook contacts and projects from CSV, and is open source.",
  },
  {
    q: "Can I use my own contract?",
    a: "Yes. Paste your contract as a template with merge fields like the client's name and event date, or upload it as a PDF and turn it into a template.",
  },
  {
    q: "Does it work in pounds, euros or other currencies?",
    a: "Amounts are stored in any currency, and each studio has one. There is no screen to change it yet: new studios start in US dollars.",
  },
];

export default function PhotographersPage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <Lead
        title="A CRM for photographers"
        answer={[
          "Clientoro takes a wedding or portrait booking from first inquiry to paid retainer: form, proposal, signed contract, deposit, questionnaire and booking link.",
          "It is open source and free to self-host, with automations included; it does not deliver galleries.",
        ]}
      />
      <Section title="Your booking flow">
        <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {flow.map((s, i) => (
            <li key={s.title}>
              <span className="type-data text-sm text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="type-heading mt-1">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 max-w-prose leading-relaxed">
          Start from the{" "}
          <Link href="/templates/photography-contract" className="underline underline-offset-4">
            free photography contract
          </Link>
          , or{" "}
          <Link href="/migrate/honeybook" className="underline underline-offset-4">
            bring your clients over from HoneyBook
          </Link>
          .
        </p>
      </Section>
      <Section title="Is it right for you?">
        <Verdicts items={verdicts} />
      </Section>
      <Section title="What you give up">
        <Prose>
          <p>
            No gallery delivery, print sales, phone app or SMS. No accounting integrations. The
            hosted cloud is not open yet, so today you self-host.
          </p>
        </Prose>
      </Section>
      <Section title="Prices compared">
        <ComparisonTable />
      </Section>
      <Section title="Questions">
        <FaqList items={faqs} />
      </Section>
      <NextSteps />
    </>
  );
}
