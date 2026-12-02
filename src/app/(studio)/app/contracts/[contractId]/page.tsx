import { Ban, Download, Send, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  deleteContractAction,
  sendContractAction,
  updateContractAction,
  voidContractAction,
} from "../../document-actions";
import { ContractDocument } from "@/components/contract-document";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { CopyLink } from "@/components/studio/copy-link";
import { DocumentStatus } from "@/components/studio/document-status";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Panel, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getDb } from "@/db/client";
import { MERGE_FIELDS } from "@/lib/esign/merge";
import {
  getContract,
  listSignatureEvents,
  previewContract,
  type ContractDetail,
} from "@/lib/docs/contracts";
import { listProposalsForProject } from "@/lib/docs/proposals";
import { formatTimestamp, todayIn } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { publicUrl } from "@/lib/public-url";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Contract" };

export default function ContractPage({ params }: PageProps<"/app/contracts/[contractId]">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <Contract params={params} />
    </Suspense>
  );
}

async function Contract({
  params,
}: {
  params: PageProps<"/app/contracts/[contractId]">["params"];
}) {
  const { workspace } = await requireStudioContext();
  const { contractId } = await params;
  const db = getDb();
  const detail = await getContract(db, workspace.id, contractId);
  if (!detail) notFound();
  const { contract, project, client } = detail;

  return (
    <>
      <PageHeader
        back={{ href: `/app/projects/${project.id}`, label: project.title }}
        context={
          <span className="flex items-center gap-4">
            <Link href={`/app/clients/${client.id}`} className="hover:text-foreground">
              {client.name}
            </Link>
            <DocumentStatus status={contract.status} />
          </span>
        }
        title={contract.renderedTitle ?? contract.title}
        actions={<Actions detail={detail} />}
      />
      {contract.status === "draft" ? (
        <DraftEditor
          detail={detail}
          workspaceId={workspace.id}
          today={todayIn(workspace.timezone)}
        />
      ) : (
        <SentView detail={detail} workspaceId={workspace.id} timeZone={workspace.timezone} />
      )}
    </>
  );
}

function Actions({ detail }: { detail: ContractDetail }) {
  const { contract, client } = detail;
  if (contract.status === "draft") {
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
          description="Nothing was sent to the client."
          confirmLabel="Delete draft"
          pendingLabel="Deleting…"
          cancelLabel="Keep draft"
          destructive
          action={deleteContractAction.bind(null, contract.id)}
        />
        <ConfirmAction
          trigger={
            <Button size="lg">
              <Send data-icon="inline-start" strokeWidth={1.6} />
              Send for signing
            </Button>
          }
          title={`Send to ${client.name} for signing?`}
          description={
            client.email
              ? `The text is locked as it appears in the preview, and ${client.email} gets a private signing link. Save any edits first.`
              : `${client.name} has no email address yet. Add one on the client's page first.`
          }
          confirmLabel="Send contract"
          pendingLabel="Sending…"
          action={sendContractAction.bind(null, contract.id)}
        />
      </>
    );
  }
  if (contract.status === "sent") {
    return (
      <ConfirmAction
        trigger={
          <Button variant="outline" size="lg">
            <Ban data-icon="inline-start" strokeWidth={1.6} />
            Void
          </Button>
        }
        title="Void this contract?"
        description="The signing link stops working. To change the terms, void it and send a new contract."
        confirmLabel="Void contract"
        pendingLabel="Voiding…"
        cancelLabel="Keep it open"
        destructive
        action={voidContractAction.bind(null, contract.id)}
      />
    );
  }
  if (contract.status === "signed") {
    return (
      <Button asChild size="lg">
        <a href={`/app/contracts/${contract.id}/pdf`}>
          <Download data-icon="inline-start" strokeWidth={1.6} />
          Signed PDF
        </a>
      </Button>
    );
  }
  return null;
}

async function DraftEditor({
  detail,
  workspaceId,
  today,
}: {
  detail: ContractDetail;
  workspaceId: string;
  today: string;
}) {
  const db = getDb();
  const { contract, project } = detail;
  const [preview, proposals] = await Promise.all([
    previewContract(db, workspaceId, detail, today),
    listProposalsForProject(db, workspaceId, project.id),
  ]);
  return (
    <div className="grid gap-14 xl:grid-cols-2">
      <Section title="Edit">
        <ActionForm action={updateContractAction.bind(null, contract.id)} className="space-y-5">
          <Field
            name="title"
            label="Title"
            required
            autoComplete="off"
            defaultValue={contract.title}
          />
          <div>
            <Label htmlFor="proposalId" className="mb-2">
              Proposal for package and total
            </Label>
            <select
              id="proposalId"
              name="proposalId"
              defaultValue={contract.proposalId ?? ""}
              className="h-10 w-full border border-input bg-card px-3 text-sm"
            >
              <option value="">None</option>
              {proposals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.status}, {formatMoney(p.total, p.currency)})
                </option>
              ))}
            </select>
          </div>
          <Field
            name="body"
            label="Contract text"
            multiline
            rows={22}
            defaultValue={contract.body}
            hint='Blank lines separate paragraphs. Start a line with "# " for a heading.'
          />
          <SubmitButton variant="outline">Save and update preview</SubmitButton>
        </ActionForm>
        <div className="mt-10">
          <h3 className="mb-3 text-sm font-medium">Merge fields</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {MERGE_FIELDS.map((f) => (
              <div key={f.key} className="contents">
                <dt className="type-data text-xs">{`{{${f.key}}}`}</dt>
                <dd className="text-muted-foreground">{f.label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Section>
      <Section title="Preview">
        {preview.unknown.length > 0 && (
          <p
            role="alert"
            className="mb-6 border border-destructive/30 bg-card p-3 text-sm text-destructive"
          >
            Unknown merge fields: {preview.unknown.map((f) => `{{${f}}}`).join(", ")}. Fix them
            before sending.
          </p>
        )}
        <Panel className="p-6 sm:p-10">
          <ContractDocument title={preview.title} body={preview.body} />
        </Panel>
      </Section>
    </div>
  );
}

async function SentView({
  detail,
  workspaceId,
  timeZone,
}: {
  detail: ContractDetail;
  workspaceId: string;
  timeZone: string;
}) {
  const { contract } = detail;
  const events = await listSignatureEvents(getDb(), workspaceId, contract.id);
  return (
    <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
      <Panel className="min-w-0 p-6 sm:p-10">
        <ContractDocument
          title={contract.renderedTitle ?? contract.title}
          body={contract.renderedBody ?? ""}
        />
      </Panel>
      <aside className="space-y-10">
        {contract.status === "sent" && (
          <CopyLink
            url={publicUrl(`/p/contract/${contract.token}`)}
            label="Client's private signing link"
          />
        )}
        {contract.status === "void" && (
          <p className="text-sm text-muted-foreground">
            Voided {contract.voidedAt ? formatTimestamp(contract.voidedAt, timeZone) : ""}. The
            signing link no longer works.
          </p>
        )}
        <Section title="Document fingerprint">
          <p className="type-data text-xs break-all">{contract.documentHash}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            SHA-256 of the exact text sent
            {contract.sentAt ? ` on ${formatTimestamp(contract.sentAt, timeZone)}` : ""}.
          </p>
        </Section>
        {events.map((event) => (
          <Section key={event.id} title="Signature">
            <dl className="space-y-3 text-sm">
              {(
                [
                  ["Signed by", event.signerName],
                  ["Email", event.signerEmail ?? "not recorded"],
                  ["Method", event.method === "drawn" ? "Drawn signature" : "Typed name"],
                  ["When", formatTimestamp(event.signedAt, timeZone)],
                  ["IP address", event.ipAddress ?? "not recorded"],
                  ["Browser", event.userAgent ?? "not recorded"],
                  ["PDF SHA-256", event.pdfSha256],
                ] as const
              ).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd
                    className={
                      label.includes("SHA") ? "type-data text-xs break-all" : "break-words"
                    }
                  >
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        ))}
      </aside>
    </div>
  );
}
