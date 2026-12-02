import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listExports, MAX_EXPORT_FILE_BYTES } from "@/lib/export/workspace-export";
import { formatTimestamp } from "@/lib/format";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Export your data" };

export default function ExportPage() {
  return (
    <Suspense fallback={<LoadingText />}>
      <Export />
    </Suspense>
  );
}

async function Export() {
  const { workspace, role } = await requireStudioContext();
  const past = await listExports(getDb(), workspace.id);
  const capMb = Math.round(MAX_EXPORT_FILE_BYTES / 1024 / 1024);
  return (
    <>
      <PageHeader
        back={{ href: "/app/settings", label: "Settings" }}
        title="Export your data"
        description="One zip file with everything in this studio, in an open format you can read without Clientoro."
      />
      <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Section title="What's in it">
          <ul className="max-w-prose list-disc space-y-2 pl-5 text-sm leading-relaxed">
            <li>
              <span className="font-medium">data.json</span>: clients, projects, notes, packages,
              proposals, contract templates, contracts with their signature records, invoices and
              payments, forms and answers, booking links and bookings, messages, workflows and
              imports.
            </li>
            <li>
              <span className="font-medium">files/</span>: files shared in the client portal, signed
              contract PDFs and imported PDFs. manifest.json lists each one with its original name.
            </li>
            <li>
              Left out: passwords, sign-in sessions, your Stripe and Google keys, and the private
              links you sent to clients.
            </li>
          </ul>
          <p className="mt-4 max-w-prose text-xs text-muted-foreground">
            Files are added up to {capMb} MB in total. Anything past that is listed in manifest.json
            as skipped; ask whoever runs your server for a full copy of the storage.
          </p>
          <div className="mt-6">
            {role === "owner" ? (
              <form method="post" action="/app/settings/export/download">
                <Button type="submit">Download export (.zip)</Button>
              </form>
            ) : (
              <p className="text-sm text-muted-foreground">Only the studio owner can export.</p>
            )}
          </div>
        </Section>
        <Section title="Past exports">
          {past.length === 0 ? (
            <p className="text-sm text-muted-foreground">No exports yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {past.map((e) => (
                <li key={e.id} className="py-2.5 text-sm">
                  <span className="type-data">
                    {formatTimestamp(e.createdAt, workspace.timezone)}
                  </span>
                  {e.actor && <span className="text-muted-foreground"> by {e.actor}</span>}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
