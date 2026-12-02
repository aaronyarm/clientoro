import type { Metadata } from "next";
import { Suspense } from "react";
import { payInvoiceAction } from "../../actions";
import { PaymentSchedule } from "@/components/payment-schedule";
import { PortalNotice, PortalShell } from "@/components/portal/portal-shell";
import { ProposalLines } from "@/components/proposal-lines";
import { ActionForm, SubmitButton } from "@/components/studio/form";
import { getDb } from "@/db/client";
import { getInvoiceByToken } from "@/lib/billing/invoices";
import { formatInvoiceNumber } from "@/lib/billing/schedule";
import { formatEventDate, todayIn } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Invoice" };

export default function PublicInvoicePage({
  params,
  searchParams,
}: PageProps<"/p/invoice/[token]">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <PublicInvoice params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PublicInvoice({
  params,
  searchParams,
}: {
  params: PageProps<"/p/invoice/[token]">["params"];
  searchParams: PageProps<"/p/invoice/[token]">["searchParams"];
}) {
  const { token } = await params;
  const { paid } = await searchParams;
  const data = await getInvoiceByToken(getDb(), token);
  if (!data) {
    return (
      <PortalNotice title="This link isn't working">
        The invoice may have been withdrawn, or the link was copied incompletely. Ask the studio to
        send it again.
      </PortalNotice>
    );
  }
  const { invoice, project, client, studio, lines, schedule, total, paidTotal, canPayOnline } =
    data;
  const today = todayIn(studio.timezone);
  const open = invoice.status !== "void" && invoice.status !== "paid";
  const remaining = total - paidTotal;

  return (
    <PortalShell studioName={studio.name}>
      <p className="mt-6 text-sm text-muted-foreground">
        <span className="type-data text-xs">{formatInvoiceNumber(invoice.number)}</span> for{" "}
        {client.name}
        {project.eventDate && <>, {formatEventDate(project.eventDate)}</>}
      </p>
      <h1 className="type-display mt-3 text-[2.6rem] sm:text-[3.5rem]">{invoice.title}</h1>

      {invoice.status === "void" ? (
        <p className="mt-8 border-l-2 border-mauve bg-card px-5 py-4 text-sm">
          {studio.name} cancelled this invoice. No payment is due on it.
        </p>
      ) : invoice.status === "paid" ? (
        <p className="mt-8 border-l-2 border-indigo bg-card px-5 py-4">
          <span className="font-medium">Paid in full.</span>{" "}
          <span className="text-sm text-muted-foreground">
            Thank you. A receipt was sent to your email.
          </span>
        </p>
      ) : (
        paid === "1" && (
          <p role="status" className="mt-8 border-l-2 border-dusk-blue bg-card px-5 py-4 text-sm">
            {schedule.some((item) => item.status === "paid")
              ? "Thank you, your payment is received. A receipt is on its way to your email."
              : "Thank you. Your payment is being confirmed; this page updates once Stripe confirms it, and you'll get a receipt by email."}
          </p>
        )
      )}

      {invoice.message && (
        <p className="mt-8 max-w-prose leading-relaxed whitespace-pre-line">{invoice.message}</p>
      )}

      <section aria-labelledby="schedule" className="mt-10">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 id="schedule" className="type-heading text-[0.95rem]">
            Payments
          </h2>
          {open && (
            <span className="text-sm text-muted-foreground">
              Left to pay{" "}
              <span className="type-data text-foreground">
                {formatMoney(remaining, invoice.currency)}
              </span>
            </span>
          )}
        </div>
        <PaymentSchedule
          items={schedule}
          currency={invoice.currency}
          today={today}
          itemAction={
            open && canPayOnline
              ? (item) =>
                  item.status === "due" ? (
                    <ActionForm action={payInvoiceAction.bind(null, token, item.id)}>
                      <SubmitButton pendingLabel="Opening…" className="w-full sm:w-auto">
                        Pay {item.label.toLowerCase()}
                      </SubmitButton>
                    </ActionForm>
                  ) : null
              : undefined
          }
        />
        {open && !canPayOnline && (
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Online payment isn&apos;t available for this invoice yet. Please contact {studio.name}{" "}
            to pay.
          </p>
        )}
        {open && canPayOnline && (
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            Payments open a secure Stripe page and go directly to {studio.name}. Card details never
            touch this site.
          </p>
        )}
      </section>

      <section aria-labelledby="lines" className="mt-12">
        <h2 id="lines" className="type-heading mb-4 text-[0.95rem]">
          What it covers
        </h2>
        <ProposalLines lines={lines} currency={invoice.currency} total={total} />
      </section>
    </PortalShell>
  );
}
