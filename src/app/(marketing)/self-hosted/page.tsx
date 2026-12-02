import type { Metadata } from "next";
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
import { REPO_URL } from "@/lib/marketing/facts";

export const metadata: Metadata = {
  title: "Self-hosted HoneyBook and Dubsado alternative",
  description:
    "Run Clientoro on your own server with Docker Compose: Postgres, file storage, email and a background worker in one command. Free, with every feature.",
};

const steps = [
  {
    name: "Get the code",
    text: "Clone the repository onto a server that has Docker with Compose.",
  },
  {
    name: "Set your secrets",
    text: "Copy .env.example to .env and set BETTER_AUTH_SECRET, ENCRYPTION_KEY and POSTGRES_PASSWORD.",
  },
  {
    name: "Start it",
    text: "Run docker compose up -d. Postgres, Mailpit, the app and the worker start; files are kept on a Docker volume.",
  },
  {
    name: "Create your studio",
    text: "Open the app in a browser and sign up. The first account owns the studio; sign-up then closes.",
  },
  {
    name: "Point email at a real provider",
    text: "Set SMTP or SES details in .env so clients receive proposals, contracts and invoices.",
  },
];

const verdicts: Verdict[] = [
  {
    who: "Has a small server or a home lab",
    pick: "Self-host",
    why: "Any Linux server with Docker can run the whole stack.",
  },
  {
    who: "Never used a terminal",
    pick: "Wait for the cloud",
    why: "Self-hosting means updates, backups and email setup are yours to do.",
  },
];

const faqs: Faq[] = [
  {
    q: "Can I self-host a HoneyBook alternative?",
    a: "Yes. Clientoro runs on your own server with Docker Compose and is free, with every feature.",
  },
  {
    q: "What does Clientoro need to run?",
    a: "Docker with Compose. The stack is Postgres 16, file storage on a Docker volume (or any S3-compatible service), an email service and a background worker, all started by one command.",
  },
  {
    q: "How do I try it with sample data?",
    a: "Set DEMO_PASSWORD in .env and run docker compose run --rm web seed on a fresh instance. It creates a demo studio, Northlight Studio, with invented clients. Use a throwaway instance: the demo owner becomes the first user.",
  },
  {
    q: "Who backs up my data?",
    a: "You do. Back up the Postgres database and the storage bucket; the self-hosting guide shows how.",
  },
];

const howTo = {
  "@context": "https://schema.org",
  "@type": "HowTo",
  name: "Self-host Clientoro with Docker Compose",
  step: steps.map((s, i) => ({
    "@type": "HowToStep",
    position: i + 1,
    name: s.name,
    text: s.text,
  })),
};

export default function SelfHostedPage() {
  return (
    <>
      <JsonLd data={faqSchema(faqs)} />
      <JsonLd data={howTo} />
      <Lead
        title="Self-host your client flow"
        answer={[
          "Clientoro is a self-hosted HoneyBook and Dubsado alternative: one docker compose up starts the app, its database, file storage, a test mail inbox and the background worker.",
          "Self-hosting is free and includes every feature; you look after updates and backups.",
        ]}
      />
      <Section title="Five steps">
        <ol className="max-w-prose space-y-5">
          {steps.map((s, i) => (
            <li key={s.name} className="grid grid-cols-[2.5rem_1fr]">
              <span className="type-data text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="font-medium">{s.name}</h3>
                <p className="mt-1 leading-relaxed text-muted-foreground">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <pre className="type-data mt-8 max-w-prose overflow-x-auto border border-border bg-card p-4 text-sm">
          {`git clone ${REPO_URL}
cd clientoro
cp .env.example .env   # then set the secrets
docker compose up -d`}
        </pre>
        <p className="mt-3 text-sm text-muted-foreground">
          The full guide is docs/self-hosting.md in the repository.
        </p>
      </Section>
      <Section title="Is it for you?">
        <Verdicts items={verdicts} />
      </Section>
      <Section title="Compared with hosted tools">
        <ComparisonTable />
      </Section>
      <Section title="Questions">
        <FaqList items={faqs} />
      </Section>
      <Section title="Not yet">
        <Prose>
          <p>
            A Coolify compose file and Unraid notes are in the repository (docs/coolify.md and
            docs/unraid.md); neither has been tested yet. No Unraid Community Applications template,
            no SMS and no custom domains.
          </p>
        </Prose>
      </Section>
    </>
  );
}
