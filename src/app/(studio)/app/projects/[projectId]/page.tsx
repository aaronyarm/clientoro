import { FilePlus2, FileSignature, Mail, PencilLine, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createInvoiceAction } from "../../billing-actions";
import { createContractAction, createProposalAction } from "../../document-actions";
import { sendQuestionnaireAction } from "../../forms-actions";
import { removeFileAction, sendMessageAction, uploadFileAction } from "../../portal-actions";
import { FileList } from "@/components/portal/file-list";
import { MessageThread } from "@/components/portal/message-thread";
import { RunList } from "@/components/workflows/run-list";
import { DocumentStatus } from "@/components/studio/document-status";
import { ActionForm, SubmitButton } from "@/components/studio/form";
import { ActivityTimeline } from "@/components/studio/activity-timeline";
import { DateTile } from "@/components/studio/date-tile";
import { LoadingText } from "@/components/studio/loading-text";
import { NotesSection } from "@/components/studio/notes-section";
import { PageHeader, Panel, Section } from "@/components/studio/page-header";
import { StageStepper } from "@/components/studio/stage-stepper";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listActivity } from "@/lib/crm/activity";
import { listNotes } from "@/lib/crm/notes";
import { getProject } from "@/lib/crm/projects";
import { listContractsForProject } from "@/lib/docs/contracts";
import { listProposalsForProject } from "@/lib/docs/proposals";
import { listInvoicesForProject } from "@/lib/billing/invoices";
import { formatInvoiceNumber } from "@/lib/billing/schedule";
import { formatMoney } from "@/lib/money";
import { STATUS_LABELS } from "@/lib/crm/stages";
import { formatEventDate, initials } from "@/lib/format";
import { listForms } from "@/lib/forms/forms";
import { listRequestsForProject } from "@/lib/forms/questionnaires";
import { listProjectFiles } from "@/lib/portal/files";
import { listMessages } from "@/lib/portal/messages";
import { listContractTemplates } from "@/lib/docs/contract-templates";
import { listRuns } from "@/lib/workflows/engine";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Project" };

export default function ProjectPage({ params }: PageProps<"/app/projects/[projectId]">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <ProjectDetail params={params} />
    </Suspense>
  );
}

async function ProjectDetail({
  params,
}: {
  params: PageProps<"/app/projects/[projectId]">["params"];
}) {
  const { workspace } = await requireStudioContext();
  const { projectId } = await params;
  const db = getDb();
  const found = await getProject(db, workspace.id, projectId);
  if (!found) notFound();
  const { project, client } = found;
  const [
    notes,
    activity,
    proposals,
    contracts,
    invoices,
    requests,
    forms,
    messages,
    files,
    runs,
    contractTemplates,
  ] = await Promise.all([
    listNotes(db, workspace.id, { projectId: project.id }),
    listActivity(db, workspace.id, { projectId: project.id }),
    listProposalsForProject(db, workspace.id, project.id),
    listContractsForProject(db, workspace.id, project.id),
    listInvoicesForProject(db, workspace.id, project.id),
    listRequestsForProject(db, workspace.id, project.id),
    listForms(db, workspace.id),
    listMessages(db, workspace.id, project.id),
    listProjectFiles(db, workspace.id, project.id),
    listRuns(db, workspace.id, { projectId: project.id, limit: 10 }),
    listContractTemplates(db, workspace.id),
  ]);
  const questionnaires = forms.filter((f) => f.kind === "questionnaire");
  const documents = [
    ...proposals.map((p) => ({
      id: p.id,
      href: `/app/proposals/${p.id}`,
      kind: "Proposal",
      title: p.title,
      status: p.status,
      meta: formatMoney(p.total, p.currency),
      createdAt: p.createdAt,
    })),
    ...contracts.map((c) => ({
      id: c.id,
      href: `/app/contracts/${c.id}`,
      kind: "Contract",
      title: c.renderedTitle ?? c.title,
      status: c.status,
      meta: null,
      createdAt: c.createdAt,
    })),
    ...invoices.map(({ invoice, total, paid }) => ({
      id: invoice.id,
      href: `/app/invoices/${invoice.id}`,
      kind: "Invoice",
      title: `${formatInvoiceNumber(invoice.number)}, ${invoice.title}`,
      status: invoice.status,
      meta:
        paid > 0 && paid < total
          ? `${formatMoney(paid, invoice.currency)} of ${formatMoney(total, invoice.currency)}`
          : formatMoney(total, invoice.currency),
      createdAt: invoice.createdAt,
    })),
    ...requests.map((r) => ({
      id: r.id,
      href: `/app/questionnaires/${r.id}`,
      kind: "Questionnaire",
      title: r.title,
      status: r.status,
      meta: null,
      createdAt: r.sentAt,
    })),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  return (
    <>
      <PageHeader
        back={{ href: "/app/projects", label: "Pipeline" }}
        context={
          <Link href={`/app/clients/${client.id}`} className="hover:text-foreground">
            {client.name}
          </Link>
        }
        title={project.title}
        actions={
          <Button asChild variant="outline" size="lg">
            <Link href={`/app/projects/${project.id}/edit`}>
              <PencilLine data-icon="inline-start" />
              Edit details
            </Link>
          </Button>
        }
      />

      <div className="grid gap-12 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-12">
          <section aria-label="Stage">
            <StageStepper projectId={project.id} stage={project.stage} />
          </section>
          <Section
            title="Documents and invoices"
            action={
              <div className="flex flex-wrap gap-1">
                <form action={createProposalAction.bind(null, project.id)}>
                  <Button type="submit" variant="ghost" size="sm">
                    <FilePlus2 data-icon="inline-start" strokeWidth={1.6} />
                    New proposal
                  </Button>
                </form>
                <form
                  action={createContractAction.bind(null, project.id)}
                  className="flex items-center gap-1"
                >
                  {contractTemplates.length > 0 && (
                    <select
                      name="templateId"
                      aria-label="Start the contract from"
                      defaultValue=""
                      className="h-8 max-w-40 border border-input bg-card px-2 text-xs"
                    >
                      <option value="">Default text</option>
                      {contractTemplates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <Button type="submit" variant="ghost" size="sm">
                    <FileSignature data-icon="inline-start" strokeWidth={1.6} />
                    New contract
                  </Button>
                </form>
                <form action={createInvoiceAction.bind(null, project.id)}>
                  <Button type="submit" variant="ghost" size="sm">
                    <ReceiptText data-icon="inline-start" strokeWidth={1.6} />
                    New invoice
                  </Button>
                </form>
              </div>
            }
          >
            {documents.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nothing sent yet. Start with a proposal; once it&apos;s accepted, send a contract to
                sign and an invoice for the deposit.
              </p>
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {documents.map((doc) => (
                  <li key={doc.id}>
                    <Link
                      href={doc.href}
                      className="group grid grid-cols-[5.5rem_1fr_auto] items-baseline gap-4 py-3 pr-2 transition-colors hover:bg-card"
                    >
                      <span className="text-xs text-muted-foreground">{doc.kind}</span>
                      <span className="min-w-0">
                        <span className="block truncate group-hover:underline group-hover:underline-offset-4">
                          {doc.title}
                        </span>
                        {doc.meta && (
                          <span className="type-data text-xs text-muted-foreground">
                            {doc.meta}
                          </span>
                        )}
                      </span>
                      <DocumentStatus status={doc.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Questionnaire">
            {questionnaires.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Questionnaires collect the details you need for the day.{" "}
                <Link
                  href="/app/forms"
                  className="text-foreground underline-offset-4 hover:underline"
                >
                  Write one in Forms
                </Link>
                , then send it from here.
              </p>
            ) : (
              <ActionForm
                action={sendQuestionnaireAction.bind(null, project.id)}
                className="flex flex-wrap items-end gap-3"
              >
                <div className="min-w-0 flex-1 basis-56">
                  <label htmlFor="formId" className="mb-2 block text-sm font-medium">
                    Send a questionnaire to {client.name}
                  </label>
                  <select
                    id="formId"
                    name="formId"
                    className="h-10 w-full border border-input bg-card px-3 text-sm"
                  >
                    {questionnaires.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
                <SubmitButton size="lg" pendingLabel="Sending…">
                  Send questionnaire
                </SubmitButton>
              </ActionForm>
            )}
          </Section>
          <Section title="Messages">
            <MessageThread
              messages={messages}
              viewer="studio"
              studioName={workspace.name}
              clientName={client.name}
              timeZone={workspace.timezone}
              action={sendMessageAction.bind(null, project.id)}
              placeholder={`Write to ${client.name}`}
              emptyText={`No messages yet. ${client.name} sees this thread in their portal${client.email ? " and gets each message by email" : ""}.`}
            />
          </Section>
          <Section title="Files">
            <FileList
              files={files}
              hrefFor={(id) => `/app/files/${id}`}
              viewer="studio"
              studioName={workspace.name}
              clientName={client.name}
              timeZone={workspace.timezone}
              uploadAction={uploadFileAction.bind(null, project.id)}
              removeActionFor={(id) => removeFileAction.bind(null, id)}
              emptyText="No files yet. Share shot lists, timelines or mood boards; the client sees them in their portal."
            />
          </Section>
          <NotesSection
            notes={notes}
            target={{ clientId: client.id, projectId: project.id }}
            timeZone={workspace.timezone}
          />
        </div>
        <aside className="space-y-12">
          <Panel className="divide-y divide-border">
            <div className="flex items-center gap-4 p-4">
              <DateTile date={project.eventDate} stage={project.stage} />
              <div>
                <p className="text-sm font-medium">{formatEventDate(project.eventDate)}</p>
                <p className="text-sm text-muted-foreground">{STATUS_LABELS[project.status]}</p>
              </div>
            </div>
            <Link
              href={`/app/clients/${client.id}`}
              className="flex items-center gap-3 p-4 hover:bg-muted/50"
            >
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center bg-peach text-xs font-medium text-indigo"
              >
                {initials(client.name)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{client.name}</span>
                {client.email && (
                  <span className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
                    <Mail className="size-3.5" />
                    {client.email}
                  </span>
                )}
              </span>
            </Link>
          </Panel>
          {runs.length > 0 && (
            <Section title="Automations">
              <RunList runs={runs} timeZone={workspace.timezone} showProject={false} emptyText="" />
            </Section>
          )}
          <Section title="Activity">
            <ActivityTimeline items={activity} timeZone={workspace.timezone} />
          </Section>
        </aside>
      </div>
    </>
  );
}
