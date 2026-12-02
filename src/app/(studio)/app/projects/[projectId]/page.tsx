import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActivityTimeline } from "@/components/studio/activity-timeline";
import { LoadingText } from "@/components/studio/loading-text";
import { NotesSection } from "@/components/studio/notes-section";
import { PageHeader, secondaryLinkClass } from "@/components/studio/page-header";
import { StageBadge } from "@/components/studio/stage-badge";
import { StageStepper } from "@/components/studio/stage-stepper";
import { getDb } from "@/db/client";
import { listActivity } from "@/lib/crm/activity";
import { listNotes } from "@/lib/crm/notes";
import { getProject } from "@/lib/crm/projects";
import { STATUS_LABELS } from "@/lib/crm/stages";
import { formatEventDate } from "@/lib/format";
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
  const [notes, activity] = await Promise.all([
    listNotes(db, workspace.id, { projectId: project.id }),
    listActivity(db, workspace.id, { projectId: project.id }),
  ]);

  return (
    <>
      <PageHeader
        back={{ href: "/app/projects", label: "Pipeline" }}
        eyebrow={
          <>
            Project for{" "}
            <Link href={`/app/clients/${client.id}`} className="text-ink hover:underline">
              {client.name}
            </Link>
          </>
        }
        title={project.title}
        actions={
          <Link href={`/app/projects/${project.id}/edit`} className={secondaryLinkClass}>
            Edit details
          </Link>
        }
      />

      <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-10">
          <section aria-labelledby="stage-heading">
            <h2 id="stage-heading" className="sr-only">
              Stage
            </h2>
            <StageStepper projectId={project.id} stage={project.stage} />
          </section>
          <NotesSection
            notes={notes}
            target={{ clientId: client.id, projectId: project.id }}
            timeZone={workspace.timezone}
          />
        </div>
        <aside className="space-y-10">
          <section className="rounded-xl border border-line bg-white p-5">
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Stage</dt>
                <dd className="mt-1">
                  <StageBadge stage={project.stage} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Event date</dt>
                <dd>{formatEventDate(project.eventDate)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Status</dt>
                <dd>{STATUS_LABELS[project.status]}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Client</dt>
                <dd>
                  <Link href={`/app/clients/${client.id}`} className="hover:underline">
                    {client.name}
                  </Link>
                  {client.email && <span className="block text-muted">{client.email}</span>}
                </dd>
              </div>
            </dl>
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
