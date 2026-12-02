import { ClipboardList, Inbox } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createFormAction } from "../forms-actions";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listForms } from "@/lib/forms/forms";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Forms" };

export default function FormsPage() {
  return (
    <Suspense fallback={<LoadingText />}>
      <Forms />
    </Suspense>
  );
}

async function Forms() {
  const { workspace } = await requireStudioContext();
  const rows = await listForms(getDb(), workspace.id);
  const lead = rows.filter((r) => r.kind === "lead");
  const questionnaires = rows.filter((r) => r.kind === "questionnaire");

  return (
    <>
      <PageHeader
        title="Forms"
        description="Inquiry forms bring new clients in from your website. Questionnaires collect the details you need once a client is booked."
      />
      <div className="grid gap-14 lg:grid-cols-2">
        <Section
          title="Inquiry forms"
          action={
            <form action={createFormAction.bind(null, "lead")}>
              <Button type="submit" variant="ghost" size="sm">
                <Inbox data-icon="inline-start" strokeWidth={1.6} />
                New inquiry form
              </Button>
            </form>
          }
        >
          {lead.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              Put a form on your website or share its link. Every reply becomes a client and a
              project in the Inquiry stage.
            </p>
          ) : (
            <FormList rows={lead} countLabel="replies" />
          )}
        </Section>
        <Section
          title="Questionnaires"
          action={
            <form action={createFormAction.bind(null, "questionnaire")}>
              <Button type="submit" variant="ghost" size="sm">
                <ClipboardList data-icon="inline-start" strokeWidth={1.6} />
                New questionnaire
              </Button>
            </form>
          }
        >
          {questionnaires.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              Write the questions once, then send them from any project. Questions can appear only
              when an earlier answer calls for them.
            </p>
          ) : (
            <FormList rows={questionnaires} countLabel="answered" />
          )}
        </Section>
      </div>
    </>
  );
}

function FormList({
  rows,
  countLabel,
}: {
  rows: Awaited<ReturnType<typeof listForms>>;
  countLabel: string;
}) {
  return (
    <ul className="divide-y divide-border border-b border-border">
      {rows.map((form) => (
        <li key={form.id}>
          <Link
            href={`/app/forms/${form.id}`}
            className="group grid grid-cols-[1fr_auto] items-baseline gap-x-6 py-4 pr-2 transition-colors hover:bg-card"
          >
            <span className="min-w-0">
              <span className="block truncate group-hover:underline group-hover:underline-offset-4">
                {form.name}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {form.fieldCount} {form.fieldCount === 1 ? "question" : "questions"}
              </span>
            </span>
            <span className="type-data text-xs text-muted-foreground">
              {form.submissions} {countLabel}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
