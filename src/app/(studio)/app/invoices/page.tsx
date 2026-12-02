import { Settings2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DocumentStatus } from "@/components/studio/document-status";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader } from "@/components/studio/page-header";
import { PaymentSetupNotice } from "@/components/studio/payment-setup-notice";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listInvoices } from "@/lib/billing/invoices";
import { formatInvoiceNumber } from "@/lib/billing/schedule";
import { paymentSetup } from "@/lib/billing/server";
import { formatEventDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Invoices" };

export default function InvoicesPage() {
  return (
    <Suspense fallback={<LoadingText />}>
      <Invoices />
    </Suspense>
  );
}

async function Invoices() {
  const { workspace } = await requireStudioContext();
  const [rows, setup] = await Promise.all([
    listInvoices(getDb(), workspace.id),
    paymentSetup(workspace.id),
  ]);
  const outstanding = rows
    .filter(
      (r) =>
        ["sent", "partial", "overdue"].includes(r.invoice.status) &&
        r.invoice.currency === workspace.currency,
    )
    .reduce((sum, r) => sum + (r.total - r.paid), 0);

  return (
    <>
      <PageHeader
        title="Invoices"
        description="Deposits and balances, paid online to your own Stripe account."
        actions={
          <Button asChild variant="outline">
            <Link href="/app/settings/payments">
              <Settings2 data-icon="inline-start" strokeWidth={1.6} />
              Payment settings
            </Link>
          </Button>
        }
      />
      {setup.state !== "ready" && <PaymentSetupNotice setup={setup} className="mb-12" />}
      {rows.length === 0 ? (
        <div className="max-w-xl border-t border-foreground/80 pt-6">
          <h2 className="type-heading text-lg">No invoices yet</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Open a project and choose New invoice. It starts from the accepted proposal, with a
            deposit due on sending and the balance before the event.
          </p>
          <Button asChild className="mt-6">
            <Link href="/app/projects">Go to the pipeline</Link>
          </Button>
        </div>
      ) : (
        <>
          <p className="mb-6 text-sm text-muted-foreground">
            Outstanding:{" "}
            <span className="type-data text-foreground">
              {formatMoney(outstanding, workspace.currency)}
            </span>
          </p>
          <ul className="divide-y divide-border border-y border-foreground/80">
            {rows.map(({ invoice, projectTitle, clientName, total, paid }) => (
              <li key={invoice.id}>
                <Link
                  href={`/app/invoices/${invoice.id}`}
                  className="group grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 py-4 pr-2 transition-colors hover:bg-card md:grid-cols-[6rem_1fr_9rem_8rem]"
                >
                  <span className="type-data text-xs text-muted-foreground">
                    {formatInvoiceNumber(invoice.number)}
                  </span>
                  <span className="min-w-0 md:order-none">
                    <span className="block truncate group-hover:underline group-hover:underline-offset-4">
                      {clientName}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {projectTitle}
                      {invoice.issuedOn
                        ? `, issued ${formatEventDate(invoice.issuedOn, "short")}`
                        : ""}
                    </span>
                  </span>
                  <span className="type-data text-sm md:text-right">
                    {paid > 0 && paid < total ? `${formatMoney(paid, invoice.currency)} / ` : ""}
                    {formatMoney(total, invoice.currency)}
                  </span>
                  <DocumentStatus status={invoice.status} className="md:justify-self-end" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
