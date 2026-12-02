import type { Metadata } from "next";
import Link from "next/link";
import { ContourSky } from "@/components/contour-sky";
import { ComparisonTable, Prose, Section } from "@/components/marketing/blocks";
import { PipelinePreview } from "@/components/pipeline-preview";
import { Button } from "@/components/ui/button";
import { REPO_URL } from "@/lib/marketing/facts";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: "Clientoro: open-source HoneyBook & Dubsado alternative" },
  description: SITE.oneLiner,
};

const steps: { title: string; body: string }[] = [
  {
    title: "Inquiry",
    body: "A form on your website drops every inquiry into the pipeline, with the client's details and date.",
  },
  {
    title: "Proposal",
    body: "Pick packages, send a proposal, and see when the client accepts it online.",
  },
  {
    title: "Contract",
    body: "The client signs in the browser. You both get the signed PDF with its audit trail.",
  },
  {
    title: "Deposit",
    body: "The invoice splits into deposit and balance, paid by card to your own Stripe account.",
  },
];

export default function HomePage() {
  return (
    <>
      <div className="pt-10 lg:pt-16">
        <h1 className="type-display max-w-4xl text-[3.4rem] sm:text-[6rem]">
          From first inquiry to paid deposit.
        </h1>
        <div className="mt-10 grid gap-10 md:grid-cols-[1fr_auto] md:items-end">
          <p data-lead className="max-w-md text-lg leading-relaxed text-muted-foreground">
            {SITE.oneLiner}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="lg">
              <Link href="/self-hosted">Self-host with Docker</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/pricing">Cloud pricing</Link>
            </Button>
          </div>
        </div>

        <div className="relative mt-16 h-[30rem] overflow-hidden">
          <ContourSky id="home" className="absolute inset-0 h-full w-full" bands={11} seed={5} />
          <div className="absolute top-12 left-1/2 hidden -translate-x-1/2 md:block">
            <PipelinePreview />
          </div>
        </div>
      </div>

      <Section title="One client flow, start to finish">
        <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title}>
              <span className="type-data text-sm text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="type-heading mt-1 text-lg">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 max-w-prose leading-relaxed">
          Questionnaires, booking links, simple workflows and a client portal come with it. Moving
          from HoneyBook or Dubsado? The importer brings contacts and projects over from CSV, with a
          report for every row.
        </p>
      </Section>

      <Section title="How it compares">
        <ComparisonTable />
      </Section>

      <Section title="Free to self-host, for good">
        <Prose>
          <p>
            Clientoro is open source under the AGPL-3.0 licence. The self-hosted version has every
            feature; one <code className="type-data">docker compose up</code> starts it. A hosted
            cloud, from the same code, is planned.
          </p>
          <p className="flex flex-wrap gap-x-6">
            <a href={REPO_URL} className="underline underline-offset-4">
              Source code
            </a>
            <Link href="/open-source" className="underline underline-offset-4">
              Why open source
            </Link>
          </p>
        </Prose>
      </Section>
    </>
  );
}
