import { ArrowDown, ArrowUp, ExternalLink, Trash2, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  addFieldAction,
  moveFieldAction,
  removeFieldAction,
  removeFormAction,
  updateFieldAction,
  updateFormDetailsAction,
} from "../../forms-actions";
import { FieldEditor } from "./field-editor";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { CopyLink } from "@/components/studio/copy-link";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { formatTimestamp } from "@/lib/format";
import { FIELD_TYPE_LABELS, LOCKED_TARGETS, type FormField } from "@/lib/forms/fields";
import { getForm, listSubmissions } from "@/lib/forms/forms";
import { publicUrl } from "@/lib/public-url";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Form" };

export default function FormEditorPage({ params }: PageProps<"/app/forms/[formId]">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <FormEditor params={params} />
    </Suspense>
  );
}

const MAP_LABELS: Record<string, string> = {
  name: "Fills the client's name",
  email: "Fills the client's email",
  phone: "Fills the client's phone",
  eventDate: "Fills the event date",
  message: "Saved as a note on the project",
};

async function FormEditor({ params }: { params: PageProps<"/app/forms/[formId]">["params"] }) {
  const { workspace } = await requireStudioContext();
  const { formId } = await params;
  const db = getDb();
  const form = await getForm(db, workspace.id, formId);
  if (!form || form.archivedAt) notFound();
  const lead = form.kind === "lead";
  const submissions = lead ? await listSubmissions(db, workspace.id, form.id, 10) : [];
  const hostedUrl = publicUrl(`/f/${form.token}`);
  const embedCode = `<iframe src="${hostedUrl}?embed=1" title="${form.title.replace(/"/g, "&quot;")}" style="width:100%;border:0;min-height:720px" loading="lazy"></iframe>
<script>addEventListener("message",function(e){var d=e.data;if(d&&d.type==="clientoro:height"&&d.token==="${form.token}"){document.querySelectorAll('iframe[src^="${hostedUrl}"]').forEach(function(f){f.style.height=d.height+"px"})}})</script>`;

  return (
    <>
      <PageHeader
        back={{ href: "/app/forms", label: "Forms" }}
        context={lead ? "Inquiry form" : "Questionnaire"}
        title={form.name}
        actions={
          <>
            {lead && (
              <Button asChild variant="outline">
                <Link href={`/f/${form.token}`} target="_blank">
                  <ExternalLink data-icon="inline-start" strokeWidth={1.6} />
                  Open the form
                </Link>
              </Button>
            )}
            <ConfirmAction
              trigger={
                <Button variant="ghost">
                  <Trash2 data-icon="inline-start" strokeWidth={1.6} />
                  Delete
                </Button>
              }
              title={`Delete ${form.name}?`}
              description={
                lead
                  ? "The link and any embeds stop working. Clients and projects it created stay."
                  : "You can't send it any more. Questionnaires already sent keep working, with their answers."
              }
              confirmLabel="Delete"
              pendingLabel="Deleting…"
              destructive
              action={removeFormAction.bind(null, form.id)}
            />
          </>
        }
      />
      <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-14">
          <Section title="Questions">
            {form.fields.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No questions yet. Add the first below.
              </p>
            ) : (
              <ol className="divide-y divide-border border-y border-border">
                {form.fields.map((field, index) => (
                  <QuestionRow
                    key={field.id}
                    formId={form.id}
                    field={field}
                    fields={form.fields}
                    index={index}
                    last={index === form.fields.length - 1}
                  />
                ))}
              </ol>
            )}
          </Section>
          <Section title="Add a question">
            <FieldEditor
              prefix="new"
              action={addFieldAction.bind(null, form.id)}
              fields={form.fields}
              submitLabel="Add question"
            />
          </Section>
        </div>
        <aside className="space-y-12">
          {lead && (
            <Section title="Share">
              <div className="space-y-6">
                <CopyLink url={hostedUrl} label="Link to the form" />
                <div>
                  <p className="mb-2 text-sm text-muted-foreground">Embed on your website</p>
                  <textarea
                    readOnly
                    aria-label="Embed code"
                    rows={6}
                    value={embedCode}
                    className="type-data w-full resize-none border border-input bg-card p-3 text-[0.7rem] leading-relaxed"
                  />
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    Paste it into an HTML block. The frame grows to fit the form.
                  </p>
                </div>
              </div>
            </Section>
          )}
          <Section title="What the client sees">
            <ActionForm action={updateFormDetailsAction.bind(null, form.id)} className="space-y-5">
              <Field
                name="name"
                label="Name (only you see this)"
                defaultValue={form.name}
                required
              />
              <Field name="title" label="Heading" defaultValue={form.title} required />
              <Field
                name="intro"
                label="Introduction"
                multiline
                rows={3}
                defaultValue={form.intro ?? ""}
              />
              {lead && (
                <Field
                  name="thankYou"
                  label="After sending"
                  multiline
                  rows={2}
                  defaultValue={form.thankYou ?? ""}
                />
              )}
              <SubmitButton variant="outline" size="default">
                Save
              </SubmitButton>
            </ActionForm>
          </Section>
          {lead && (
            <Section title="Latest replies">
              {submissions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No replies yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {submissions.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-baseline justify-between gap-3 py-2.5 text-sm"
                    >
                      {s.projectId ? (
                        <Link
                          href={`/app/projects/${s.projectId}`}
                          className="truncate hover:underline"
                        >
                          {s.clientName ?? s.projectTitle ?? "Reply"}
                        </Link>
                      ) : (
                        <span className="truncate">{s.clientName ?? "Reply"}</span>
                      )}
                      <span className="type-data shrink-0 text-xs text-muted-foreground">
                        {formatTimestamp(s.createdAt, workspace.timezone)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          )}
        </aside>
      </div>
    </>
  );
}

function QuestionRow({
  formId,
  field,
  fields,
  index,
  last,
}: {
  formId: string;
  field: FormField;
  fields: FormField[];
  index: number;
  last: boolean;
}) {
  const locked = Boolean(field.mapTo && LOCKED_TARGETS.includes(field.mapTo));
  const source = field.showIf ? fields.find((f) => f.id === field.showIf!.fieldId) : null;
  return (
    <li className="py-4">
      <div className="flex items-start gap-4">
        <span className="type-data w-6 shrink-0 pt-0.5 text-xs text-muted-foreground">
          {String(index + 1).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {field.label}
            {field.required && <span className="sr-only"> (required)</span>}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {FIELD_TYPE_LABELS[field.type]}
            {field.required ? ", required" : ""}
            {field.options.length > 0 ? `: ${field.options.join(", ")}` : ""}
          </p>
          {source && (
            <p className="mt-1 text-xs text-foreground/80">
              Shown when “{source.label}” is {field.showIf!.equals}
            </p>
          )}
          {field.mapTo && (
            <p className="mt-1 text-xs text-foreground/80">{MAP_LABELS[field.mapTo]}</p>
          )}
          <details className="group mt-3">
            <summary className="cursor-pointer text-sm underline-offset-4 hover:underline">
              Edit
            </summary>
            <div className="mt-4 border-l border-border pl-4">
              <FieldEditor
                prefix={field.id}
                action={updateFieldAction.bind(null, formId, field.id)}
                fields={fields}
                field={field}
                submitLabel="Save question"
              />
            </div>
          </details>
        </div>
        <div className="flex shrink-0 items-center">
          <form action={moveFieldAction.bind(null, formId, field.id, "up")}>
            <Button
              type="submit"
              variant="ghost"
              size="icon"
              disabled={index === 0}
              aria-label={`Move “${field.label}” up`}
            >
              <ArrowUp strokeWidth={1.6} />
            </Button>
          </form>
          <form action={moveFieldAction.bind(null, formId, field.id, "down")}>
            <Button
              type="submit"
              variant="ghost"
              size="icon"
              disabled={last}
              aria-label={`Move “${field.label}” down`}
            >
              <ArrowDown strokeWidth={1.6} />
            </Button>
          </form>
          {!locked && (
            <form action={removeFieldAction.bind(null, formId, field.id)}>
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                aria-label={`Remove “${field.label}”`}
                className="text-muted-foreground hover:text-destructive"
              >
                <X strokeWidth={1.6} />
              </Button>
            </form>
          )}
        </div>
      </div>
    </li>
  );
}
