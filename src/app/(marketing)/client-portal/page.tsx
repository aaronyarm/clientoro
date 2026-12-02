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
  title: "Client portal for freelancers and small studios",
  description:
    "Clientoro's client portal: clients open a magic link to see their proposals, contracts, invoices, files and messages. No password. Open source and free to self-host.",
};

const inside: { title: string; body: string }[] = [
  {
    title: "Documents",
    body: "Proposals, contracts and invoices you've sent. Drafts stay hidden.",
  },
  { title: "Files", body: "Shot lists, timelines, mood boards, both ways, up to 10 MB each." },
  { title: "Messages", body: "One thread per project. Each new message also goes out by email." },
  { title: "Projects", body: "A client with several projects sees each one, and nobody else's." },
];

const verdicts: Verdict[] = [
  {
    who: "Freelancer or solo studio tired of email threads",
    pick: "Clientoro's portal",
    why: "Documents, files and messages for each project in one place, opened from a link.",
  },
  {
    who: "Agency that needs several staff in one account",
    pick: "Not yet",
    why: "Clientoro has no team invites yet; each account is one studio owner.",
  },
  {
    who: "Clients who expect a branded portal on your own domain",
    pick: "Not yet",
    why: "Custom domains are planned for the cloud, not built.",
  },
];

const faqs: Faq[] = [
  {
    q: "Do my clients need a password?",
    a: "No. You send a link from the client's page. It works for 14 days, can be used more than once, and you can revoke it at any time.",
  },
  {
    q: "What can clients see in the portal?",
    a: "Their own projects with the proposals, contracts and invoices you sent, shared files and messages. Never another client's work, and never your drafts or imported files.",
  },
  {
    q: "Is the portal included in the free version?",
    a: "Yes. Every feature is in the free self-hosted version.",
  },
];

export default function ClientPortalPage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <Lead
        title="A client portal without passwords"
        answer={[
          "Clientoro gives each client a private link to their projects: proposals, contracts, invoices, files and messages in one place.",
          "The link lasts 14 days and you can revoke it; the portal is in the free, open-source self-hosted version.",
        ]}
      />
      <Section title="What clients see">
        <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {inside.map((i) => (
            <div key={i.title}>
              <dt className="type-heading">{i.title}</dt>
              <dd className="mt-1 leading-relaxed text-muted-foreground">{i.body}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="Who it suits">
        <Verdicts items={verdicts} />
      </Section>
      <Section title="Privacy">
        <Prose>
          <p>
            Only a fingerprint of each link is stored, so a database leak doesn&apos;t expose
            working links. Files download as attachments and aren&apos;t cached. Revoking a
            client&apos;s access ends every link they have.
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
