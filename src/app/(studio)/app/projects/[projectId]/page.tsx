import { Mail, PencilLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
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
import { STATUS_LABELS } from "@/lib/crm/stages";
import { formatEventDate, initials } from "@/lib/format";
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
          <Section title="Activity">
            <ActivityTimeline items={activity} timeZone={workspace.timezone} />
          </Section>
        </aside>
      </div>
    </>
  );
}
