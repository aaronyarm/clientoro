import { Download, Trash2 } from "lucide-react";
import Link from "next/link";
import {
  aiTemplateAction,
  deleteDocumentAction,
  manualTemplateAction,
} from "@/app/(studio)/app/import-actions";
import { ActionButton } from "@/components/studio/action-button";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { Button } from "@/components/ui/button";
import type { ImportDocument } from "@/db/schema";
import { formatTimestamp } from "@/lib/format";
import { DOCUMENT_KIND_LABELS } from "@/lib/import/documents";

const MANUAL: Record<ImportDocument["kind"], string> = {
  contract: "Make a contract template from the text",
  questionnaire: "Make a questionnaire from the text",
  proposal: "Make a package from the text",
};

function resultLink(doc: ImportDocument) {
  const r = doc.result;
  if (!r) return null;
  const by = doc.resultBy === "ai" ? "Rebuilt with AI" : "Made from the text";
  if (r.type === "contract_template")
    return { href: `/app/templates/${r.id}`, label: `${by}: open the contract template` };
  if (r.type === "questionnaire")
    return { href: `/app/forms/${r.id}`, label: `${by}: open the questionnaire` };
  return {
    href: "/app/packages",
    label: `${by}: ${r.ids.length} ${r.ids.length === 1 ? "package" : "packages"} in Packages`,
  };
}

/** Imported PDFs with what can be done with each. Studio-only. */
export function DocumentList({
  items,
  aiOn,
  timeZone,
  showClient = true,
}: {
  items: { document: ImportDocument; clientName: string | null }[];
  aiOn: boolean;
  timeZone: string;
  showClient?: boolean;
}) {
  return (
    <ul className="divide-y divide-border border-y border-border">
      {items.map(({ document: doc, clientName }) => {
        const link = resultLink(doc);
        return (
          <li key={doc.id} className="grid gap-3 py-4 sm:grid-cols-[1fr_auto]">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium" dir="auto">
                {doc.name}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {DOCUMENT_KIND_LABELS[doc.kind]}
                {showClient && clientName ? `, for ${clientName}` : ""}
                {doc.pages ? `, ${doc.pages} ${doc.pages === 1 ? "page" : "pages"}` : ""}
                <span className="type-data ml-2">{formatTimestamp(doc.createdAt, timeZone)}</span>
              </p>
              {!doc.text && (
                <p className="mt-2 text-xs text-muted-foreground">
                  No text could be read from this PDF (it may be a scan). It&apos;s kept here as a
                  file.
                </p>
              )}
              {link ? (
                <Link
                  href={link.href}
                  className="mt-2 inline-block text-sm underline underline-offset-4"
                >
                  {link.label}
                </Link>
              ) : (
                <div className="mt-3 flex flex-wrap gap-3">
                  <ActionButton
                    action={manualTemplateAction.bind(null, doc.id)}
                    pendingLabel="Making…"
                  >
                    {MANUAL[doc.kind]}
                  </ActionButton>
                  {aiOn && doc.text && (
                    <ActionButton
                      action={aiTemplateAction.bind(null, doc.id)}
                      pendingLabel="Rebuilding…"
                    >
                      Rebuild with AI
                    </ActionButton>
                  )}
                </div>
              )}
              {doc.aiError && !doc.result && (
                <p className="mt-2 border-l-2 border-destructive pl-3 text-xs">
                  Last AI attempt: {doc.aiError}
                </p>
              )}
            </div>
            <div className="flex items-start gap-1">
              <Button asChild variant="ghost" size="sm">
                <a href={`/app/import/files/${doc.id}`}>
                  <Download data-icon="inline-start" strokeWidth={1.6} />
                  PDF
                </a>
              </Button>
              <ConfirmAction
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${doc.name}`}>
                    <Trash2 strokeWidth={1.6} />
                  </Button>
                }
                title={`Delete ${doc.name}?`}
                description="The PDF is deleted. Templates already made from it stay."
                confirmLabel="Delete"
                pendingLabel="Deleting…"
                destructive
                action={deleteDocumentAction.bind(null, doc.id)}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
