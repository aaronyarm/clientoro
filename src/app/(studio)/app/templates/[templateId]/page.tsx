import { Trash2 } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { deleteContractTemplateAction, updateContractTemplateAction } from "../../import-actions";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { getContractTemplate } from "@/lib/docs/contract-templates";
import { MERGE_FIELDS, unknownMergeFields } from "@/lib/esign/merge";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Contract template" };

export default function TemplatePage({ params }: PageProps<"/app/templates/[templateId]">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <Template params={params} />
    </Suspense>
  );
}

async function Template({
  params,
}: {
  params: PageProps<"/app/templates/[templateId]">["params"];
}) {
  const { workspace } = await requireStudioContext();
  const { templateId } = await params;
  const template = await getContractTemplate(getDb(), workspace.id, templateId);
  if (!template) notFound();
  const unknown = unknownMergeFields(template.body);

  return (
    <>
      <PageHeader
        back={{ href: "/app/import", label: "Import" }}
        context="Contract template"
        title={template.name}
        actions={
          <ConfirmAction
            trigger={
              <Button variant="ghost">
                <Trash2 data-icon="inline-start" strokeWidth={1.6} />
                Delete
              </Button>
            }
            title={`Delete ${template.name}?`}
            description="Contracts already made from it keep their text."
            confirmLabel="Delete"
            pendingLabel="Deleting…"
            destructive
            action={deleteContractTemplateAction.bind(null, template.id)}
          />
        }
      />
      <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
        <Section title="Text">
          {unknown.length > 0 && (
            <p className="mb-5 border-l-2 border-destructive pl-4 text-sm">
              Fix these fields before sending a contract made from this template:{" "}
              {unknown.map((u) => `{{${u}}}`).join(", ")}.
            </p>
          )}
          <ActionForm
            action={updateContractTemplateAction.bind(null, template.id)}
            className="space-y-5"
          >
            <Field name="name" label="Name" defaultValue={template.name} required />
            <Field
              name="body"
              label="Contract text"
              multiline
              rows={24}
              defaultValue={template.body}
            />
            <SubmitButton size="default">Save template</SubmitButton>
          </ActionForm>
        </Section>
        <aside>
          <Section title="Fields you can use">
            <ul className="space-y-2 text-sm">
              {MERGE_FIELDS.map((f) => (
                <li key={f.key}>
                  <code className="type-data text-xs">{`{{${f.key}}}`}</code>
                  <span className="block text-xs text-muted-foreground">{f.label}</span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
              Check the text against the original PDF before you use it. Imports and AI rebuilds can
              miss or reword clauses.
            </p>
          </Section>
        </aside>
      </div>
    </>
  );
}
