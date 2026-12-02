import { Ban, Send, Trash2, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  addInvoiceLineAction,
  deleteInvoiceAction,
  removeInvoiceLineAction,
  sendInvoiceAction,
  updateInvoiceAction,
  voidInvoiceAction,
} from "../../billing-actions";
import { PaymentSchedule } from "@/components/payment-schedule";
import { ProposalLines } from "@/components/proposal-lines";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { CopyLink } from "@/components/studio/copy-link";
import { DocumentStatus } from "@/components/studio/document-status";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Panel, Section } from "@/components/studio/page-header";
import { PaymentSetupNotice } from "@/components/studio/payment-setup-notice";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { getInvoice } from "@/lib/billing/invoices";
import { buildSchedule, formatInvoiceNumber } from "@/lib/billing/schedule";
import { paymentSetup } from "@/lib/billing/server";
import { formatEventDate, formatTimestamp, todayIn } from "@/lib/format";
import { formatMoney, toMoneyInput } from "@/lib/money";
import { publicUrl } from "@/lib/public-url";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Invoice" };

type Detail = NonNullable<Awaited<ReturnType<typeof getInvoice>>>;

export default function InvoicePage({ params }: PageProps<"/app/invoices/[invoiceId]">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <Invoice params={params} />
    </Suspense>
  );
}

async function Invoice({ params }: { params: PageProps<"/app/invoices/[invoiceId]">["params"] }) {
  const { workspace } = await requireStudioContext();
  const { invoiceId } = await params;
  const detail = await getInvoice(getDb(), workspace.id, invoiceId);
  if (!detail) notFound();
  const { invoice, project, client } = detail;
  const draft = invoice.status === "draft";
  const setup = await paymentSetup(workspace.id);
  const today = todayIn(workspace.timezone);

  return (
    <>
      <PageHeader
        back={{ href: `/app/projects/${project.id}`, label: project.title }}
        context={
          <span className="flex items-center gap-4">
            <Link href={`/app/clients/${client.id}`} className="hover:text-foreground">
              {client.name}
            </Link>
            {invoice.number !== null && (
              <span className="type-data text-xs">{formatInvoiceNumber(invoice.number)}</span>
            )}
            <DocumentStatus status={invoice.status} />
          </span>
        }
        title={invoice.title}
        actions={draft ? <DraftActions detail={detail} /> : <SentActions detail={detail} />}
      />
      {setup.state !== "ready" && invoice.status !== "void" && invoice.status !== "paid" && (
        <PaymentSetupNotice setup={setup} className="mb-12" />
      )}
      {draft ? (
        <DraftEditor detail={detail} today={today} />
      ) : (
        <SentView detail={detail} today={today} timeZone={workspace.timezone} />
      )}
    </>
  );
}

function DraftActions({ detail }: { detail: Detail }) {
  const { invoice, client, total, lines } = detail;
  return (
    <>
      <ConfirmAction
        trigger={
          <Button variant="ghost" className="text-muted-foreground hover:text-destructive">
            <Trash2 data-icon="inline-start" />
            Delete draft
          </Button>
        }
        title="Delete this draft?"
        description="The draft and its lines are removed. Nothing was sent to the client."
        confirmLabel="Delete draft"
        pendingLabel="Deleting…"
        cancelLabel="Keep draft"
        destructive
        action={deleteInvoiceAction.bind(null, invoice.id)}
      />
      <ConfirmAction
        trigger={
          <Button size="lg" disabled={lines.length === 0}>
            <Send data-icon="inline-start" strokeWidth={1.6} />
            Send invoice
          </Button>
        }
        title={`Send to ${client.name}?`}
        description={
          client.email
            ? `${client.email} gets an email with a private link to pay ${formatMoney(total, invoice.currency)} as scheduled. The invoice gets its number and can't be edited after sending.`
            : `${client.name} has no email address yet. Add one on the client's page first.`
        }
        confirmLabel="Send invoice"
        pendingLabel="Sending…"
        action={sendInvoiceAction.bind(null, invoice.id)}
      />
    </>
  );
}

function SentActions({ detail }: { detail: Detail }) {
  const { invoice } = detail;
  if (!["sent", "partial", "overdue"].includes(invoice.status) || detail.paidTotal > 0) return null;
  return (
    <ConfirmAction
      trigger={
        <Button variant="ghost" className="text-muted-foreground hover:text-destructive">
          <Ban data-icon="inline-start" />
          Void
        </Button>
      }
      title="Void this invoice?"
      description="The client's link shows the invoice as cancelled and can no longer take payments. The invoice and its number stay on record."
      confirmLabel="Void invoice"
      pendingLabel="Voiding…"
      cancelLabel="Keep it"
      destructive
      action={voidInvoiceAction.bind(null, invoice.id)}
    />
  );
}

function DraftEditor({ detail, today }: { detail: Detail; today: string }) {
  const { invoice, lines, total } = detail;
  const preview = buildSchedule({
    total,
    depositPercent: invoice.depositPercent,
    issuedOn: today,
    balanceDueOn:
      invoice.balanceDueOn && invoice.balanceDueOn >= today ? invoice.balanceDueOn : null,
  });
  return (
    <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0 space-y-12">
        <Section title="Lines">
          {lines.length === 0 ? (
            <p className="border-y border-border py-6 text-sm text-muted-foreground">
              No lines yet. Add what the client is paying for.
            </p>
          ) : (
            <ProposalLines
              lines={lines}
              currency={invoice.currency}
              total={total}
              lineAction={(line) => (
                <form action={removeInvoiceLineAction.bind(null, invoice.id, line.id)}>
                  <Button
                    type="submit"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${line.description}`}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X />
                  </Button>
                </form>
              )}
            />
          )}
          <ActionForm
            action={addInvoiceLineAction.bind(null, invoice.id)}
            resetOnSuccess
            className="mt-8 grid max-w-xl grid-cols-[1fr_5rem] gap-3"
          >
            <Field
              name="description"
              label="Item"
              autoComplete="off"
              className="col-span-2"
              placeholder="Album, 30 pages"
            />
            <Field
              name="price"
              label={`Price (${invoice.currency})`}
              inputMode="decimal"
              autoComplete="off"
              placeholder="450.00"
            />
            <Field name="quantity" label="Qty" type="number" min={1} max={999} defaultValue="1" />
            <Field name="details" label="Details" multiline rows={2} className="col-span-2" />
            <SubmitButton
              variant="outline"
              pendingLabel="Adding…"
              className="col-span-2 justify-self-start"
            >
              Add line
            </SubmitButton>
          </ActionForm>
        </Section>
        <Section title="Payment schedule">
          {preview.ok ? (
            <>
              <PaymentSchedule
                items={preview.items.map((item, i) => ({
                  ...item,
                  id: String(i),
                  status: "due" as const,
                }))}
                currency={invoice.currency}
                today={today}
              />
              <p className="mt-3 text-xs text-muted-foreground">
                Preview. Dates are fixed when you send: the deposit is due that day.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{preview.error}</p>
          )}
        </Section>
      </div>
      <Section title="Terms">
        <ActionForm action={updateInvoiceAction.bind(null, invoice.id)} className="space-y-4">
          <Field
            name="title"
            label="Title"
            required
            autoComplete="off"
            defaultValue={invoice.title}
          />
          <Field
            name="depositPercent"
            label="Deposit (%)"
            type="number"
            min={0}
            max={99}
            defaultValue={String(invoice.depositPercent)}
            hint="Due when you send. Use 0 for one payment in full."
          />
          <Field
            name="balanceDueOn"
            label="Balance due"
            type="date"
            defaultValue={invoice.balanceDueOn ?? ""}
            hint="Leave empty to make it due on sending."
          />
          <div className="grid grid-cols-2 gap-3">
            <Field
              name="lateFeeAmount"
              label={`Late fee (${invoice.currency})`}
              inputMode="decimal"
              autoComplete="off"
              defaultValue={
                invoice.lateFeeAmount ? toMoneyInput(invoice.lateFeeAmount, invoice.currency) : ""
              }
            />
            <Field
              name="lateFeeAfterDays"
              label="After days"
              type="number"
              min={1}
              max={365}
              defaultValue={invoice.lateFeeAfterDays ? String(invoice.lateFeeAfterDays) : ""}
            />
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">
            Optional. Added once, as a new line, when a payment is this many days late.
          </p>
          <Field
            name="message"
            label="Note to the client"
            multiline
            rows={3}
            defaultValue={invoice.message ?? ""}
          />
          <SubmitButton variant="outline">Save terms</SubmitButton>
        </ActionForm>
      </Section>
    </div>
  );
}

function SentView({
  detail,
  today,
  timeZone,
}: {
  detail: Detail;
  today: string;
  timeZone: string;
}) {
  const { invoice, lines, total, schedule, payments, paidTotal } = detail;
  return (
    <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0 space-y-12">
        <Section title="Payment schedule">
          <PaymentSchedule items={schedule} currency={invoice.currency} today={today} />
          <p className="mt-4 flex justify-between text-sm">
            <span className="text-muted-foreground">Received</span>
            <span className="type-data">
              {formatMoney(paidTotal, invoice.currency)} of {formatMoney(total, invoice.currency)}
            </span>
          </p>
        </Section>
        <Section title="Lines">
          {invoice.message && (
            <p className="mb-6 max-w-prose leading-relaxed whitespace-pre-line">
              {invoice.message}
            </p>
          )}
          <ProposalLines lines={lines} currency={invoice.currency} total={total} />
        </Section>
        {payments.length > 0 && (
          <Section title="Payments">
            <ul className="divide-y divide-border border-y border-border text-sm">
              {payments.map((p) => {
                const item = schedule.find((s) => s.id === p.scheduleItemId);
                return (
                  <li
                    key={p.id}
                    className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 py-3 sm:grid-cols-[1fr_auto_auto]"
                  >
                    <span>
                      {item?.label ?? "Payment"}
                      {p.method === "us_bank_account"
                        ? ", bank transfer"
                        : p.method === "card"
                          ? ", card"
                          : ""}
                    </span>
                    <span className="type-data">{formatMoney(p.amount, p.currency)}</span>
                    <span className="col-span-2 text-xs text-muted-foreground sm:col-span-1">
                      {p.status === "succeeded"
                        ? `Received ${formatTimestamp(p.succeededAt ?? p.createdAt, timeZone)}`
                        : p.status === "pending"
                          ? "Processing"
                          : "Failed"}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Refunds and disputes are handled in your Stripe dashboard.
            </p>
          </Section>
        )}
      </div>
      <aside className="space-y-10">
        <Panel className="divide-y divide-border">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 p-4 text-sm">
            <dt className="text-muted-foreground">Issued</dt>
            <dd className="type-data text-xs">
              {invoice.issuedOn ? formatEventDate(invoice.issuedOn, "short") : "No"}
            </dd>
            {invoice.lastReminderAt && (
              <>
                <dt className="text-muted-foreground">Reminded</dt>
                <dd className="type-data text-xs">
                  {formatTimestamp(invoice.lastReminderAt, timeZone)}, {invoice.reminderCount} sent
                </dd>
              </>
            )}
            {invoice.lateFeeAmount && invoice.lateFeeAfterDays && (
              <>
                <dt className="text-muted-foreground">Late fee</dt>
                <dd className="text-xs">
                  {formatMoney(invoice.lateFeeAmount, invoice.currency)} after{" "}
                  {invoice.lateFeeAfterDays} days
                  {invoice.lateFeeAppliedAt ? ", added" : ""}
                </dd>
              </>
            )}
          </dl>
          {invoice.status !== "void" && (
            <div className="p-4">
              <CopyLink
                url={publicUrl(`/p/invoice/${invoice.token}`)}
                label="Client's payment link"
              />
            </div>
          )}
        </Panel>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Clients get an automatic reminder three days before each payment is due, and every three
          days while it is overdue.
        </p>
      </aside>
    </div>
  );
}
