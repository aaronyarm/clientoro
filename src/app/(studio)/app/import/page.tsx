import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/studio/action-button";
import { Suspense } from "react";
import { DocumentList } from "@/components/import/document-list";
import { CsvUploadForm, PdfUploadForm } from "@/components/import/upload-forms";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { addPhotographyStarterAction } from "../import-actions";
import { getDb } from "@/db/client";
import { listClients } from "@/lib/crm/clients";
import { listContractTemplates } from "@/lib/docs/contract-templates";
import { formatTimestamp } from "@/lib/format";
import { aiFromEnv } from "@/lib/import/ai";
import { listImportDocuments } from "@/lib/import/documents";
import { listImports, SOURCE_LABELS } from "@/lib/import/imports";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Import" };

export default function ImportPage() {
  return (
    <Suspense fallback={<LoadingText />}>
      <Import />
    </Suspense>
  );
}

async function Import() {
  const { workspace } = await requireStudioContext();
  const db = getDb();
  const [past, documents, clientList, templates] = await Promise.all([
    listImports(db, workspace.id),
    listImportDocuments(db, workspace.id),
    listClients(db, workspace.id, { limit: 500 }),
    listContractTemplates(db, workspace.id),
  ]);
  const aiOn = aiFromEnv() !== null;

  return (
    <>
      <PageHeader
        title="Import"
        description="Bring your contacts, projects and documents over from HoneyBook, Dubsado or a spreadsheet. Every row gets a result, so you can see what came across and what needs a look."
      />
      <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-14">
          <Section title="Contacts and projects (CSV)">
            <CsvUploadForm />
            <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
              Import contacts first, then projects, so projects find their clients by email.
              Invoices and payments are not imported: totals land in a note on the project.
            </p>
          </Section>
          <Section title="Documents (PDF)">
            <PdfUploadForm clients={clientList.map((c) => ({ id: c.id, name: c.name }))} />
            <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
              {aiOn
                ? "You can rebuild each PDF into a template with AI. Its text is sent to the AI service this server is set up with. You can also make a template from the text yourself."
                : "AI isn't set up on this server, so PDFs are kept as files and you can make a template from their text yourself."}{" "}
              Imported PDFs are only visible to your studio, never in the client portal.
            </p>
          </Section>
          {documents.length > 0 && (
            <Section title="Imported documents">
              <DocumentList items={documents} aiOn={aiOn} timeZone={workspace.timezone} />
            </Section>
          )}
        </div>
        <aside className="space-y-12">
          <Section title="Past imports">
            {past.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing imported yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {past.map((p) => (
                  <li key={p.id} className="py-3 text-sm">
                    <Link
                      href={`/app/import/${p.id}`}
                      className="font-medium hover:underline"
                      dir="auto"
                    >
                      {p.fileName}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {p.kind === "contacts" ? "Contacts" : "Projects"} from{" "}
                      {SOURCE_LABELS[p.source]}
                      {", "}
                      {p.status === "mapping"
                        ? "columns not confirmed"
                        : p.status === "done"
                          ? `${p.imported} imported, ${p.review} to review, ${p.skipped} skipped`
                          : p.status === "running"
                            ? "importing"
                            : "stopped"}
                    </p>
                    <p className="type-data mt-0.5 text-xs text-muted-foreground">
                      {formatTimestamp(p.createdAt, workspace.timezone)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Contract templates">
            {templates.length > 0 ? (
              <>
                <ul className="divide-y divide-border">
                  {templates.map((t) => (
                    <li key={t.id} className="py-2.5 text-sm">
                      <Link href={`/app/templates/${t.id}`} className="hover:underline">
                        {t.name}
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-muted-foreground">
                  Choose one next to “New contract” on a project.
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Make one from an imported PDF, or start from the free photography contract.
              </p>
            )}
            <div className="mt-4">
              <ActionButton action={addPhotographyStarterAction} pendingLabel="Adding">
                Add the photography contract
              </ActionButton>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              A starting point, not legal advice: fill in the [bracketed] parts and have a lawyer
              where you work review it.
            </p>
          </Section>
          <Section title="Good to know">
            <ul className="space-y-3 text-xs leading-relaxed text-muted-foreground">
              <li>
                HoneyBook exports contacts as CSV, and projects and payments through its reports.
                Contracts come out as PDFs only.
              </li>
              <li>
                Dubsado exports contacts as CSV. Forms and workflows are rebuilt by hand, or from
                PDFs here.
              </li>
              <li>No import is perfect. Check the rows marked “needs review” after each import.</li>
              <li>Clientoro is not affiliated with HoneyBook or Dubsado.</li>
            </ul>
          </Section>
        </aside>
      </div>
    </>
  );
}
