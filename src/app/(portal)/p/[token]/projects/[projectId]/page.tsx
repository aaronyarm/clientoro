import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { clientMessageAction, clientUploadAction } from "../../../portal-actions";
import { BookingsList } from "@/components/portal/bookings-list";
import { ClientStatus } from "@/components/portal/client-status";
import { FileList } from "@/components/portal/file-list";
import { MessageThread } from "@/components/portal/message-thread";
import { PortalRefusal } from "@/components/portal/portal-gate";
import { PortalNotice, PortalShell } from "@/components/portal/portal-shell";
import { Section } from "@/components/studio/page-header";
import { STAGE_BG } from "@/components/studio/stage-badge";
import { getDb } from "@/db/client";
import { PIPELINE_STAGES, STAGE_LABELS } from "@/lib/crm/stages";
import { formatEventDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { resolvePortalToken } from "@/lib/portal/access";
import { getPortalProject, listPortalBookings, listPortalDocuments } from "@/lib/portal/data";
import { listProjectFiles } from "@/lib/portal/files";
import { listMessages } from "@/lib/portal/messages";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Your project" };

type Params = PageProps<"/p/[token]/projects/[projectId]">["params"];

export default function PortalProjectPage({
  params,
}: PageProps<"/p/[token]/projects/[projectId]">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <PortalProject params={params} />
    </Suspense>
  );
}

async function PortalProject({ params }: { params: Params }) {
  const { token, projectId } = await params;
  const db = getDb();
  const lookup = await resolvePortalToken(db, token);
  if (lookup.status !== "ok") return <PortalRefusal lookup={lookup} token={token} />;
  const { access } = lookup;
  // The project must belong to the token's client; anything else looks like a missing page.
  const project = await getPortalProject(db, access, projectId);
  if (!project) {
    return (
      <PortalNotice title="This project isn't here">
        It may have been removed.{" "}
        <Link href={`/p/${token}`} className="text-foreground underline underline-offset-4">
          See your projects
        </Link>
        .
      </PortalNotice>
    );
  }
  const ws = access.workspaceId;
  const [documents, bookings, messages, files] = await Promise.all([
    listPortalDocuments(db, access, project.id),
    listPortalBookings(db, access, { projectId: project.id }),
    listMessages(db, ws, project.id),
    listProjectFiles(db, ws, project.id),
  ]);
  const studioName = access.workspace.name;
  const current = PIPELINE_STAGES.indexOf(project.stage);

  return (
    <PortalShell studioName={studioName}>
      <Link
        href={`/p/${token}`}
        className="mt-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        Your projects
      </Link>
      {project.eventDate && (
        <p className="mt-6 text-sm text-muted-foreground">{formatEventDate(project.eventDate)}</p>
      )}
      <h1 className="type-display mt-3 text-[2.4rem] break-words sm:text-[3.25rem]">
        {project.title}
      </h1>

      {current >= 0 && (
        <ol className="mt-8 grid grid-cols-4 border border-border" aria-label="Progress">
          {PIPELINE_STAGES.map((stage, i) => (
            <li
              key={stage}
              aria-current={i === current ? "step" : undefined}
              className={cn(
                "border-l border-border px-2 pt-2 pb-2.5 text-[0.7rem] first:border-l-0 sm:px-3 sm:text-xs",
                i <= current ? STAGE_BG[stage] : "bg-card",
                i <= current && i >= 2 ? "text-dawn" : "text-indigo",
                i > current && "text-muted-foreground",
              )}
            >
              <span className="type-data block opacity-70">0{i + 1}</span>
              <span className="mt-3 block truncate">{STAGE_LABELS[stage]}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="mt-12 space-y-12">
        <Section title="Documents">
          {documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing to review yet. Proposals, contracts, invoices and questionnaires from{" "}
              {studioName} appear here.
            </p>
          ) : (
            <ul className="divide-y divide-border border-y border-border">
              {documents.map((doc) => (
                <li key={`${doc.kind}-${doc.id}`}>
                  <Link
                    href={doc.href}
                    className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3 pr-1 transition-colors hover:bg-card sm:grid-cols-[6.5rem_1fr_auto_auto]"
                  >
                    <span className="text-xs text-muted-foreground sm:order-none">{doc.kind}</span>
                    <span className="col-span-2 row-start-2 min-w-0 sm:col-span-1 sm:row-start-auto">
                      <span className="block truncate group-hover:underline group-hover:underline-offset-4">
                        {doc.title}
                      </span>
                      {doc.amount && (
                        <span className="type-data text-xs text-muted-foreground">
                          {doc.amount.paid > 0 && doc.amount.paid < doc.amount.total
                            ? `${formatMoney(doc.amount.paid, doc.amount.currency)} of ${formatMoney(doc.amount.total, doc.amount.currency)} paid`
                            : formatMoney(doc.amount.total, doc.amount.currency)}
                        </span>
                      )}
                    </span>
                    <span className="col-start-2 row-start-1 justify-self-end sm:col-start-auto sm:row-start-auto">
                      <ClientStatus doc={doc} />
                    </span>
                    <ArrowRight
                      className="hidden size-4 text-muted-foreground sm:block"
                      strokeWidth={1.6}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        {bookings.length > 0 && (
          <Section title="Coming up">
            <BookingsList bookings={bookings} />
          </Section>
        )}

        <Section title="Messages">
          <MessageThread
            messages={messages}
            viewer="client"
            studioName={studioName}
            clientName={access.client.name}
            timeZone={access.workspace.timezone}
            action={clientMessageAction.bind(null, token, project.id)}
            placeholder={`Write to ${studioName}`}
            emptyText={`Questions about your project? Write to ${studioName} here; they get an email for each message.`}
          />
        </Section>

        <Section title="Files">
          <FileList
            files={files}
            hrefFor={(id) => `/p/${token}/projects/${project.id}/files/${id}`}
            viewer="client"
            studioName={studioName}
            clientName={access.client.name}
            timeZone={access.workspace.timezone}
            uploadAction={clientUploadAction.bind(null, token, project.id)}
            emptyText={`No files yet. Share inspiration, a timeline or a guest list with ${studioName}.`}
          />
        </Section>
      </div>
    </PortalShell>
  );
}
