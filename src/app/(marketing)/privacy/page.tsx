import type { Metadata } from "next";
import Link from "next/link";
import { Lead, Prose, Section } from "@/components/marketing/blocks";
import { DRAFT_NOTICE, LEGAL_UPDATED, LEGAL_UPDATED_LABEL } from "@/lib/marketing/legal";

export const metadata: Metadata = {
  title: "Privacy (draft)",
  description:
    "How Clientoro handles personal data, self-hosted and in the planned cloud. A draft, not yet reviewed by a lawyer.",
};

export default function PrivacyPage() {
  return (
    <>
      <Lead
        title="Privacy"
        answer={[
          "When you self-host Clientoro, your studio's data stays on your server and the project receives none of it.",
          "For the planned cloud, studios own their clients' data and Clientoro processes it only to run the service.",
        ]}
      />
      <p data-draft className="mt-6 max-w-prose border-l-2 border-peach pl-4 text-sm">
        {DRAFT_NOTICE}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Last updated <time dateTime={LEGAL_UPDATED}>{LEGAL_UPDATED_LABEL}</time>.
      </p>

      <Section title="Self-hosted">
        <Prose>
          <p>
            Whoever runs the server is responsible for the data on it. Clientoro has no telemetry or
            analytics and does not contact the project. The server connects only to services its
            operator configures: an email provider, the studio&apos;s own Stripe account, Google
            Calendar if connected, and an AI provider if one is set up.
          </p>
        </Prose>
      </Section>
      <Section title="Cloud (planned)">
        <Prose>
          <p>
            The cloud is not open yet. When it opens, each studio is the controller of its
            clients&apos; data and Clientoro acts as its processor, as described in the{" "}
            <Link href="/dpa" className="underline underline-offset-4">
              data processing terms (draft)
            </Link>
            .
          </p>
        </Prose>
      </Section>
      <Section title="What the software stores">
        <Prose>
          <ul>
            <li>
              Studio accounts: name, email, and a password hash. Sessions are kept in the database.
            </li>
            <li>
              Clients and projects: what the studio enters or imports, and what clients send through
              forms, bookings, the portal and signatures (including the signer&apos;s IP address and
              browser, kept as evidence).
            </li>
            <li>Files clients and studios share, signed contract PDFs and imported PDFs.</li>
            <li>
              Payment records, not card numbers: card payments go to the studio&apos;s own Stripe
              account, and Stripe handles the card.
            </li>
          </ul>
        </Prose>
      </Section>
      <Section title="Who else sees data">
        <Prose>
          <ul>
            <li>The email provider the operator configures, to deliver messages.</li>
            <li>The studio&apos;s own Stripe account, when a client pays.</li>
            <li>Google, only if the studio connects its calendar (busy times only).</li>
            <li>
              Cloud only: Polar, which sells cloud subscriptions as the seller. It receives the
              studio owner&apos;s email and handles the card at checkout; Clientoro stores only the
              plan, its status and Polar&apos;s reference ids.
            </li>
            <li>
              The AI provider the operator configures, only when a studio chooses Rebuild with AI on
              an imported PDF; it receives that PDF&apos;s text.
            </li>
          </ul>
        </Prose>
      </Section>
      <Section title="Your rights">
        <Prose>
          <p>
            A studio owner can export everything in the studio at any time, from Settings, as JSON
            and files. Clients should contact the studio they work with, which controls their data.
            Deleting a whole studio is handled on request for now: signed contracts and payments are
            legal records, and how long they are kept is still to be decided.
          </p>
          <p>Clientoro is not HIPAA compliant and should not hold health records.</p>
        </Prose>
      </Section>
    </>
  );
}
