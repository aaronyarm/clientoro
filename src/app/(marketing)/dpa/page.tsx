import type { Metadata } from "next";
import Link from "next/link";
import { Lead, Prose, Section } from "@/components/marketing/blocks";
import { DRAFT_NOTICE, LEGAL_UPDATED, LEGAL_UPDATED_LABEL } from "@/lib/marketing/legal";

export const metadata: Metadata = {
  title: "Data processing terms (draft)",
  description:
    "Draft data processing terms for Clientoro cloud: who controls what, which providers process data, and how export works.",
};

export default function DpaPage() {
  return (
    <>
      <Lead
        title="Data processing terms"
        answer={[
          "In Clientoro cloud, each studio controls its clients' data and Clientoro processes it on the studio's behalf, only to run the service.",
          "These terms do not apply to self-hosting, where the operator controls everything on their own server.",
        ]}
      />
      <p data-draft className="mt-6 max-w-prose border-l-2 border-peach pl-4 text-sm">
        {DRAFT_NOTICE}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Last updated <time dateTime={LEGAL_UPDATED}>{LEGAL_UPDATED_LABEL}</time>.
      </p>

      <Section title="Roles">
        <Prose>
          <p>
            The studio is the controller. Clientoro, through a company still to be named, is the
            processor and acts only on the studio&apos;s instructions, given by using the product.
          </p>
        </Prose>
      </Section>
      <Section title="Data and purpose">
        <Prose>
          <p>
            Contact details, project details, documents, messages, files, signatures and payment
            records of the studio&apos;s clients, processed to provide inquiry forms, proposals,
            contracts, invoices, scheduling and the client portal. See the{" "}
            <Link href="/privacy" className="underline underline-offset-4">
              privacy draft
            </Link>{" "}
            for the full list.
          </p>
        </Prose>
      </Section>
      <Section title="Subprocessors">
        <Prose>
          <p>
            Hosting, storage and email providers are not chosen yet and will be listed here before
            the cloud opens. Stripe is not a Clientoro subprocessor: studios connect their own
            Stripe account and contract with Stripe directly. An AI provider is used only if one is
            set up and the studio chooses Rebuild with AI. Cloud subscriptions are sold through
            Polar, which acts as the seller: it receives the studio owner&apos;s email and payment
            details at checkout, and never the studio&apos;s client data.
          </p>
        </Prose>
      </Section>
      <Section title="Security">
        <Prose>
          <ul>
            <li>Every record belongs to one studio, and every query is scoped to it.</li>
            <li>Stored Stripe and Google keys are encrypted (AES-256-GCM).</li>
            <li>Client portal links are stored only as a fingerprint and expire after 14 days.</li>
            <li>
              Signed contracts carry a document hash and an audit trail that can&apos;t be edited.
            </li>
          </ul>
        </Prose>
      </Section>
      <Section title="Export and deletion">
        <Prose>
          <p>
            The studio owner can export all studio data at any time as JSON and files. Deleting a
            studio is handled on request; signed contracts and payment records may need to be kept
            for a legal period, which is still to be set.
          </p>
        </Prose>
      </Section>
    </>
  );
}
