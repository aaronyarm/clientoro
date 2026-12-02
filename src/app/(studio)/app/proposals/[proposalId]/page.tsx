import { Send, Trash2, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  addCustomLineAction,
  addPackageLineAction,
  deleteProposalAction,
  removeLineAction,
  sendProposalAction,
  updateProposalAction,
} from "../../document-actions";
import { ProposalLines } from "@/components/proposal-lines";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { CopyLink } from "@/components/studio/copy-link";
import { DocumentStatus } from "@/components/studio/document-status";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Panel, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listPackages } from "@/lib/docs/packages";
import { getProposal, type ProposalDetail } from "@/lib/docs/proposals";
import { formatEventDate, formatTimestamp } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { publicUrl } from "@/lib/public-url";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Proposal" };

export default function ProposalPage({ params }: PageProps<"/app/proposals/[proposalId]">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <Proposal params={params} />
    </Suspense>
  );
}

async function Proposal({
  params,
}: {
  params: PageProps<"/app/proposals/[proposalId]">["params"];
}) {
  const { workspace } = await requireStudioContext();
  const { proposalId } = await params;
  const db = getDb();
  const detail = await getProposal(db, workspace.id, proposalId);
  if (!detail) notFound();
  const { proposal, project, client } = detail;
  const draft = proposal.status === "draft";

  return (
    <>
      <PageHeader
        back={{ href: `/app/projects/${project.id}`, label: project.title }}
        context={
          <span className="flex items-center gap-4">
            <Link href={`/app/clients/${client.id}`} className="hover:text-foreground">
              {client.name}
            </Link>
            <DocumentStatus status={proposal.status} />
          </span>
        }
        title={proposal.title}
        actions={draft && <DraftActions detail={detail} />}
      />
      {draft ? (
        <DraftEditor detail={detail} packages={await listPackages(db, workspace.id)} />
      ) : (
        <SentView detail={detail} timeZone={workspace.timezone} />
      )}
    </>
  );
}

function DraftActions({ detail }: { detail: ProposalDetail }) {
  const { proposal, client, total, lines } = detail;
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
        action={deleteProposalAction.bind(null, proposal.id)}
      />
      <ConfirmAction
        trigger={
          <Button size="lg" disabled={lines.length === 0}>
            <Send data-icon="inline-start" strokeWidth={1.6} />
            Send to client
          </Button>
        }
        title={`Send to ${client.name}?`}
        description={
          client.email
            ? `${client.email} gets an email with a private link to review and accept the proposal for ${formatMoney(total, proposal.currency)}. You can't edit it after sending.`
            : `${client.name} has no email address yet. Add one on the client's page first.`
        }
        confirmLabel="Send proposal"
        pendingLabel="Sending…"
        action={sendProposalAction.bind(null, proposal.id)}
      />
    </>
  );
}

function DraftEditor({
  detail,
  packages,
}: {
  detail: ProposalDetail;
  packages: Awaited<ReturnType<typeof listPackages>>;
}) {
  const { proposal, lines, total } = detail;
  return (
    <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0 space-y-12">
        <Section title="Lines">
          {lines.length === 0 ? (
            <p className="border-y border-border py-6 text-sm text-muted-foreground">
              No lines yet. Add a package or a custom line.
            </p>
          ) : (
            <ProposalLines
              lines={lines}
              currency={proposal.currency}
              total={total}
              lineAction={(line) => (
                <form action={removeLineAction.bind(null, proposal.id, line.id)}>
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
          <div className="mt-8 grid gap-8 md:grid-cols-2">
            <div>
              <h3 className="mb-3 text-sm font-medium">Add a package</h3>
              {packages.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  <Link href="/app/packages" className="underline underline-offset-4">
                    Create packages
                  </Link>{" "}
                  to reuse your usual offers.
                </p>
              ) : (
                <ActionForm
                  action={addPackageLineAction.bind(null, proposal.id)}
                  className="flex gap-2"
                >
                  <label htmlFor="packageId" className="sr-only">
                    Package
                  </label>
                  <select
                    id="packageId"
                    name="packageId"
                    className="h-10 min-w-0 flex-1 border border-input bg-card px-3 text-sm"
                  >
                    {packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}, {formatMoney(p.priceAmount, p.currency)}
                      </option>
                    ))}
                  </select>
                  <SubmitButton variant="outline" pendingLabel="Adding…">
                    Add
                  </SubmitButton>
                </ActionForm>
              )}
            </div>
            <div>
              <h3 className="mb-3 text-sm font-medium">Add a custom line</h3>
              <ActionForm
                action={addCustomLineAction.bind(null, proposal.id)}
                resetOnSuccess
                className="grid grid-cols-[1fr_5rem] gap-3"
              >
                <Field
                  name="description"
                  label="Item"
                  autoComplete="off"
                  className="col-span-2"
                  placeholder="Second shooter"
                />
                <Field
                  name="price"
                  label={`Price (${proposal.currency})`}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="350.00"
                />
                <Field
                  name="quantity"
                  label="Qty"
                  type="number"
                  min={1}
                  max={999}
                  defaultValue="1"
                />
                <Field name="details" label="Details" multiline rows={2} className="col-span-2" />
                <SubmitButton
                  variant="outline"
                  pendingLabel="Adding…"
                  className="col-span-2 justify-self-start"
                >
                  Add line
                </SubmitButton>
              </ActionForm>
            </div>
          </div>
        </Section>
      </div>
      <Section title="Details">
        <ActionForm action={updateProposalAction.bind(null, proposal.id)} className="space-y-4">
          <Field
            name="title"
            label="Title"
            required
            autoComplete="off"
            defaultValue={proposal.title}
          />
          <Field
            name="message"
            label="Message to the client"
            multiline
            rows={4}
            defaultValue={proposal.message ?? ""}
            hint="Shown above the lines."
          />
          <Field
            name="expiresOn"
            label="Last day to accept"
            type="date"
            defaultValue={proposal.expiresOn ?? ""}
            hint="Optional."
          />
          <SubmitButton variant="outline">Save details</SubmitButton>
        </ActionForm>
      </Section>
    </div>
  );
}

function SentView({ detail, timeZone }: { detail: ProposalDetail; timeZone: string }) {
  const { proposal, lines, total } = detail;
  return (
    <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
      <div className="min-w-0">
        {proposal.message && (
          <p className="mb-8 max-w-prose leading-relaxed whitespace-pre-line">{proposal.message}</p>
        )}
        <ProposalLines lines={lines} currency={proposal.currency} total={total} />
      </div>
      <aside className="space-y-10">
        <Panel className="divide-y divide-border">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 p-4 text-sm">
            <dt className="text-muted-foreground">Sent</dt>
            <dd className="type-data text-xs">
              {proposal.sentAt ? formatTimestamp(proposal.sentAt, timeZone) : "No"}
            </dd>
            {proposal.respondedAt && (
              <>
                <dt className="text-muted-foreground">
                  {proposal.status === "accepted" ? "Accepted" : "Declined"}
                </dt>
                <dd className="type-data text-xs">
                  {formatTimestamp(proposal.respondedAt, timeZone)}
                </dd>
              </>
            )}
            {proposal.expiresOn && (
              <>
                <dt className="text-muted-foreground">Last day</dt>
                <dd className="type-data text-xs">
                  {formatEventDate(proposal.expiresOn, "short")}
                </dd>
              </>
            )}
          </dl>
          <div className="p-4">
            <CopyLink
              url={publicUrl(`/p/proposal/${proposal.token}`)}
              label="Client's private link"
            />
          </div>
        </Panel>
        {proposal.status === "accepted" && (
          <p className="text-sm leading-relaxed text-muted-foreground">
            Accepted. Next, send a contract from the{" "}
            <Link
              href={`/app/projects/${detail.project.id}`}
              className="text-foreground underline underline-offset-4"
            >
              project page
            </Link>
            . It fills in the package and total from this proposal.
          </p>
        )}
      </aside>
    </div>
  );
}
