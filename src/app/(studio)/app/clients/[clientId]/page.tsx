import { Mail, MapPin, PencilLine, Phone, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createProjectAction, deleteClientAction } from "../../actions";
import { createPortalLinkAction, revokePortalAccessAction } from "../../portal-actions";
import { ActivityTimeline } from "@/components/studio/activity-timeline";
import { DocumentList } from "@/components/import/document-list";
import { DateTile } from "@/components/studio/date-tile";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { DeleteClientButton } from "@/components/studio/delete-client-button";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { NotesSection } from "@/components/studio/notes-section";
import { CreatePortalLink } from "@/components/studio/portal-access";
import { PageHeader, Panel, Section } from "@/components/studio/page-header";
import { StageBadge } from "@/components/studio/stage-badge";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listActivity } from "@/lib/crm/activity";
import { getClient } from "@/lib/crm/clients";
import { listNotes } from "@/lib/crm/notes";
import { listProjects } from "@/lib/crm/projects";
import { formatEventDate, formatTimestamp } from "@/lib/format";
import { aiFromEnv } from "@/lib/import/ai";
import { listImportDocuments } from "@/lib/import/documents";
import { portalSummary } from "@/lib/portal/access";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Client" };

export default function ClientPage({ params }: PageProps<"/app/clients/[clientId]">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <ClientDetail params={params} />
    </Suspense>
  );
}

async function ClientDetail({
  params,
}: {
  params: PageProps<"/app/clients/[clientId]">["params"];
}) {
  const { workspace } = await requireStudioContext();
  const { clientId } = await params;
  const db = getDb();
  const client = await getClient(db, workspace.id, clientId);
  if (!client) notFound();
  const [projects, notes, activity, portal, documents] = await Promise.all([
    listProjects(db, workspace.id, { clientId: client.id }),
    listNotes(db, workspace.id, { clientId: client.id }),
    listActivity(db, workspace.id, { clientId: client.id }),
    portalSummary(db, workspace.id, client.id),
    listImportDocuments(db, workspace.id, client.id),
  ]);
  const day = (d: Date) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: workspace.timezone,
      month: "short",
      day: "numeric",
    }).format(d);

  const contact = [
    client.email && {
      icon: Mail,
      label: "Email",
      value: client.email,
      href: `mailto:${client.email}`,
    },
    client.phone && {
      icon: Phone,
      label: "Phone",
      value: client.phone,
      href: `tel:${client.phone}`,
    },
    client.address && { icon: MapPin, label: "Address", value: client.address },
  ].filter(Boolean) as { icon: typeof Mail; label: string; value: string; href?: string }[];

  return (
    <>
      <PageHeader
        back={{ href: "/app/clients", label: "Clients" }}
        title={client.name}
        actions={
          <>
            {projects.length === 0 && (
              <DeleteClientButton
                name={client.name}
                action={deleteClientAction.bind(null, client.id)}
              />
            )}
            <Button asChild variant="outline" size="lg">
              <Link href={`/app/clients/${client.id}/edit`}>
                <PencilLine data-icon="inline-start" />
                Edit
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-12 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-12">
          <Section title="Projects">
            {projects.length > 0 && (
              <ul className="mb-3 divide-y divide-border border-y border-border">
                {projects.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/app/projects/${p.id}`}
                      className="group flex items-center gap-5 py-3 pr-2 transition-colors hover:bg-card"
                    >
                      <DateTile date={p.eventDate} stage={p.stage} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate group-hover:underline group-hover:underline-offset-4">
                          {p.title}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {formatEventDate(p.eventDate)}
                        </span>
                      </span>
                      <StageBadge stage={p.stage} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <details
              className="group border border-dashed border-input open:border-solid open:border-border open:bg-card"
              open={projects.length === 0}
            >
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm text-muted-foreground hover:text-foreground group-open:text-foreground [&::-webkit-details-marker]:hidden">
                <Plus className="size-4" strokeWidth={1.6} />
                New project for {client.name}
              </summary>
              <ActionForm
                action={createProjectAction.bind(null, client.id)}
                className="grid gap-4 px-4 pb-4 sm:grid-cols-[1fr_11rem_auto] sm:items-end"
              >
                <Field
                  name="title"
                  label="Project title"
                  required
                  autoComplete="off"
                  placeholder="Family portraits"
                />
                <Field name="eventDate" label="Event date" type="date" />
                <SubmitButton size="lg" pendingLabel="Creating…">
                  Create project
                </SubmitButton>
              </ActionForm>
            </details>
          </Section>

          {documents.length > 0 && (
            <Section title="Imported documents">
              <p className="mb-4 text-sm text-muted-foreground">
                Only your studio sees these; they aren&apos;t in {client.name}&apos;s portal.
              </p>
              <DocumentList
                items={documents}
                aiOn={aiFromEnv() !== null}
                timeZone={workspace.timezone}
                showClient={false}
              />
            </Section>
          )}

          <NotesSection
            notes={notes}
            target={{ clientId: client.id }}
            timeZone={workspace.timezone}
            showProject
          />
        </div>

        <aside className="space-y-12">
          <Section title="Contact">
            <Panel>
              {contact.length === 0 ? (
                <p className="p-3 text-sm text-muted-foreground">
                  No contact details.{" "}
                  <Link
                    href={`/app/clients/${client.id}/edit`}
                    className="underline underline-offset-4"
                  >
                    Add some
                  </Link>
                </p>
              ) : (
                <dl>
                  {contact.map(({ icon: Icon, label, value, href }) => (
                    <div key={label} className="flex gap-3 p-3">
                      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0">
                        <dt className="sr-only">{label}</dt>
                        <dd className="text-sm break-words whitespace-pre-line">
                          {href ? (
                            <a href={href} className="underline-offset-4 hover:underline">
                              {value}
                            </a>
                          ) : (
                            value
                          )}
                        </dd>
                      </div>
                    </div>
                  ))}
                </dl>
              )}
              {client.notes && (
                <p className="border-t border-border p-3 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                  {client.notes}
                </p>
              )}
            </Panel>
          </Section>
          <Section title="Client portal">
            <p className="mb-4 text-sm leading-relaxed text-muted-foreground">
              {portal.latest ? (
                <>
                  {portal.active === 1 ? "One link works" : `${portal.active} links work`}, the
                  newest until <span className="type-data">{day(portal.latest)}</span>.
                </>
              ) : (
                <>
                  A private page where {client.name} sees documents, invoices, files and messages.
                  No password; links work for 14 days.
                </>
              )}
              {portal.lastUsedAt && (
                <>
                  {" "}
                  Last opened{" "}
                  <span className="type-data">
                    {formatTimestamp(portal.lastUsedAt, workspace.timezone)}
                  </span>
                  .
                </>
              )}
            </p>
            <CreatePortalLink
              action={createPortalLinkAction.bind(null, client.id)}
              hasEmail={Boolean(client.email)}
            />
            {portal.active > 0 && (
              <div className="mt-3">
                <ConfirmAction
                  trigger={
                    <Button variant="ghost" size="sm">
                      Turn off links
                    </Button>
                  }
                  title="Turn off portal links?"
                  description={`Every portal link ${client.name} has stops working at once, and old links can't ask for a new one. Proposal, contract and invoice links sent separately keep working.`}
                  confirmLabel="Turn off links"
                  pendingLabel="Turning off…"
                  destructive
                  action={revokePortalAccessAction.bind(null, client.id)}
                />
              </div>
            )}
          </Section>
          <Section title="Activity">
            <ActivityTimeline items={activity} timeZone={workspace.timezone} />
          </Section>
        </aside>
      </div>
    </>
  );
}
