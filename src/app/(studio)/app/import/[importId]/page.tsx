import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { discardImportAction, runImportAction } from "../../import-actions";
import { MappingForm } from "@/components/import/mapping-form";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import type { ImportRowResult } from "@/db/schema";
import { getImport, SOURCE_LABELS } from "@/lib/import/imports";
import { requireStudioContext } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Import" };

export default function ImportDetailPage({ params }: PageProps<"/app/import/[importId]">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <ImportDetail params={params} />
    </Suspense>
  );
}

const OUTCOME: Record<ImportRowResult["outcome"], { label: string; swatch: string }> = {
  imported: { label: "Imported", swatch: "bg-stage-delivered" },
  review: { label: "Needs review", swatch: "bg-stage-inquiry" },
  skipped: { label: "Skipped", swatch: "bg-background ring-1 ring-indigo/30 ring-inset" },
};

async function ImportDetail({ params }: { params: PageProps<"/app/import/[importId]">["params"] }) {
  const { workspace } = await requireStudioContext();
  const { importId } = await params;
  const item = await getImport(getDb(), workspace.id, importId);
  if (!item) notFound();
  const what = item.kind === "contacts" ? "Contacts" : "Projects";
  const context = `${what} from ${SOURCE_LABELS[item.source]}`;

  if (item.status === "mapping") {
    return (
      <>
        <PageHeader
          back={{ href: "/app/import", label: "Import" }}
          context={context}
          title="Check the columns"
          description={`${item.fileName} has ${item.rowCount} ${item.rowCount === 1 ? "row" : "rows"}. We matched the columns we recognised; change any that are wrong. Column names differ between tools and exports.`}
          actions={
            <ConfirmAction
              trigger={<Button variant="ghost">Discard</Button>}
              title="Discard this file?"
              description="Nothing has been imported from it. The uploaded rows are deleted."
              confirmLabel="Discard"
              pendingLabel="Discarding…"
              destructive
              action={discardImportAction.bind(null, item.id)}
            />
          }
        />
        <div className="space-y-14">
          <Section title="First rows">
            <div className="overflow-x-auto border border-border bg-card">
              <table className="w-full text-left text-xs">
                <caption className="sr-only">The first rows of the file</caption>
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    {item.headers.map((h, i) => (
                      <th key={i} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(item.rows ?? []).slice(0, 3).map((row, r) => (
                    <tr key={r}>
                      {row.map((c, i) => (
                        <td key={i} className="max-w-48 truncate px-3 py-2" dir="auto">
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
          <Section title="Columns">
            <MappingForm
              kind={item.kind}
              headers={item.headers}
              sample={(item.rows ?? []).slice(0, 3)}
              mapping={item.mapping ?? {}}
              rowCount={item.rowCount}
              action={runImportAction.bind(null, item.id)}
            />
          </Section>
        </div>
      </>
    );
  }

  const review = item.report.filter((r) => r.outcome === "review");
  return (
    <>
      <PageHeader
        back={{ href: "/app/import", label: "Import" }}
        context={context}
        title={
          item.status === "done"
            ? "Import finished"
            : item.status === "running"
              ? "Importing"
              : "Import stopped"
        }
        description={
          item.status === "failed"
            ? `The import stopped part way: ${item.error ?? "unknown problem"}. Rows listed below were handled; upload the file again to retry, rows already imported are skipped.`
            : `${item.fileName}: ${item.imported} imported, ${item.review} imported but need a look, ${item.skipped} skipped. Nothing was emailed to anyone.`
        }
      />
      <div className="space-y-14">
        <dl className="grid max-w-xl grid-cols-3 border-y border-border">
          {(
            [
              ["Imported", item.imported],
              ["Needs review", item.review],
              ["Skipped", item.skipped],
            ] as const
          ).map(([label, n]) => (
            <div
              key={label}
              className="border-r border-border py-4 pr-4 last:border-r-0 [&:not(:first-child)]:pl-4"
            >
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="type-data mt-1 text-2xl">{n}</dd>
            </div>
          ))}
        </dl>
        {review.length > 0 && (
          <p className="max-w-2xl border-l-2 border-stage-inquiry pl-4 text-sm">
            {review.length} {review.length === 1 ? "row was" : "rows were"} imported with something
            to check. Open each one from the list below.
          </p>
        )}
        <Section title="Every row">
          <ol className="divide-y divide-border border-y border-border">
            {item.report.map((r) => {
              const o = OUTCOME[r.outcome];
              const href = r.projectId
                ? `/app/projects/${r.projectId}`
                : r.clientId
                  ? `/app/clients/${r.clientId}`
                  : null;
              return (
                <li
                  key={r.row}
                  className="grid grid-cols-[4.5rem_1fr] gap-x-4 gap-y-1 py-2.5 text-sm sm:grid-cols-[4.5rem_9rem_1fr_auto]"
                >
                  <span className="type-data text-xs leading-5 text-muted-foreground">
                    Line {r.row}
                  </span>
                  <span className="inline-flex items-center gap-2 text-xs leading-5">
                    <span aria-hidden className={cn("inline-block size-2.5", o.swatch)} />
                    {o.label}
                  </span>
                  <span className="col-span-2 min-w-0 sm:col-span-1">{r.message}</span>
                  {href && (
                    <Link
                      href={href}
                      className="col-span-2 text-xs underline underline-offset-4 sm:col-span-1"
                    >
                      {r.projectId ? "Open project" : "Open client"}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </Section>
      </div>
    </>
  );
}
