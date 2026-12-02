import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { createProjectAction, deleteClientAction } from "../../actions";
import { ActivityTimeline } from "@/components/studio/activity-timeline";
import { DeleteClientButton } from "@/components/studio/delete-client-button";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { NotesSection } from "@/components/studio/notes-section";
import { PageHeader, secondaryLinkClass } from "@/components/studio/page-header";
import { StageBadge } from "@/components/studio/stage-badge";
import { getDb } from "@/db/client";
import { listActivity } from "@/lib/crm/activity";
import { getClient } from "@/lib/crm/clients";
import { listNotes } from "@/lib/crm/notes";
import { listProjects } from "@/lib/crm/projects";
import { formatEventDate } from "@/lib/format";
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
  const [projects, notes, activity] = await Promise.all([
    listProjects(db, workspace.id, { clientId: client.id }),
    listNotes(db, workspace.id, { clientId: client.id }),
    listActivity(db, workspace.id, { clientId: client.id }),
  ]);

  const contact = [
    client.email && { label: "Email", value: client.email, href: `mailto:${client.email}` },
    client.phone && { label: "Phone", value: client.phone, href: `tel:${client.phone}` },
    client.address && { label: "Address", value: client.address },
  ].filter(Boolean) as { label: string; value: string; href?: string }[];

  return (
    <>
      <PageHeader
        back={{ href: "/app/clients", label: "Clients" }}
        eyebrow="Client"
        title={client.name}
        actions={
          <>
            <Link href={`/app/clients/${client.id}/edit`} className={secondaryLinkClass}>
              Edit
            </Link>
            {projects.length === 0 && (
              <DeleteClientButton action={deleteClientAction.bind(null, client.id)} />
            )}
          </>
        }
      />

      <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-10">
          <section aria-labelledby="projects-heading">
            <h2 id="projects-heading" className="font-display text-lg font-semibold">
              Projects
            </h2>
            {projects.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No projects yet. Start one below.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-white">
                {projects.map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/app/projects/${p.id}`}
                      className="flex items-center justify-between gap-4 p-4 hover:bg-paper"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{p.title}</span>
                        <span className="text-sm text-muted">{formatEventDate(p.eventDate)}</span>
                      </span>
                      <StageBadge stage={p.stage} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <details className="group mt-4 rounded-xl border border-line bg-white">
              <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium">
                <span className="text-accent">+</span> New project for {client.name}
              </summary>
              <ActionForm
                action={createProjectAction.bind(null, client.id)}
                className="grid gap-4 border-t border-line p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
              >
                <Field name="title" label="Project title" required autoComplete="off" />
                <Field name="eventDate" label="Event date" type="date" />
                <SubmitButton pendingLabel="Creating…">Create</SubmitButton>
              </ActionForm>
            </details>
          </section>

          <NotesSection
            notes={notes}
            target={{ clientId: client.id }}
            timeZone={workspace.timezone}
            showProject
          />
        </div>

        <aside className="space-y-10">
          <section
            aria-labelledby="contact-heading"
            className="rounded-xl border border-line bg-white p-5"
          >
            <h2 id="contact-heading" className="text-sm font-medium text-muted">
              Contact
            </h2>
            {contact.length === 0 ? (
              <p className="mt-2 text-sm text-muted">
                No contact details.{" "}
                <Link
                  href={`/app/clients/${client.id}/edit`}
                  className="underline underline-offset-4"
                >
                  Add some
                </Link>
                .
              </p>
            ) : (
              <dl className="mt-3 space-y-3 text-sm">
                {contact.map((item) => (
                  <div key={item.label}>
                    <dt className="text-xs text-muted">{item.label}</dt>
                    <dd className="break-words whitespace-pre-line">
                      {item.href ? (
                        <a href={item.href} className="hover:underline">
                          {item.value}
                        </a>
                      ) : (
                        item.value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {client.notes && (
              <p className="mt-4 border-t border-line pt-4 text-sm whitespace-pre-wrap text-muted">
                {client.notes}
              </p>
            )}
          </section>
          <section aria-labelledby="activity-heading">
            <h2 id="activity-heading" className="mb-4 font-display text-lg font-semibold">
              Activity
            </h2>
            <ActivityTimeline items={activity} timeZone={workspace.timezone} />
          </section>
        </aside>
      </div>
    </>
  );
}
