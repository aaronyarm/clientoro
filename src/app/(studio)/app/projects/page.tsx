import { ArrowRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { moveStageAction } from "../actions";
import { LoadingText } from "@/components/studio/loading-text";
import { EmptyState, PageHeader } from "@/components/studio/page-header";
import { StageDot } from "@/components/studio/stage-badge";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listProjects, type ProjectListItem } from "@/lib/crm/projects";
import { nextStage, PIPELINE_STAGES, STAGE_LABELS, STATUS_LABELS } from "@/lib/crm/stages";
import { formatEventDate } from "@/lib/format";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Pipeline" };

export default function PipelinePage({ searchParams }: PageProps<"/app/projects">) {
  return (
    <>
      <PageHeader
        title="Pipeline"
        description="Every project, by stage. Move one along when it progresses."
      />
      <Suspense fallback={<LoadingText />}>
        <Pipeline searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Pipeline({
  searchParams,
}: {
  searchParams: PageProps<"/app/projects">["searchParams"];
}) {
  const { workspace } = await requireStudioContext();
  const showArchived = (await searchParams).view === "archived";
  const projects = await listProjects(getDb(), workspace.id);
  const archived = projects.filter((p) => p.stage === "archived");

  if (projects.length === 0) {
    return (
      <EmptyState
        title="Your pipeline is empty"
        body="Each inquiry you add starts here as a project."
        action={
          <Button asChild size="lg">
            <Link href="/app/inquiries/new">
              <Plus data-icon="inline-start" />
              Add an inquiry
            </Link>
          </Button>
        }
      />
    );
  }

  const tabs = (
    <div className="mb-6 inline-flex rounded-xl border border-border bg-card p-1 text-sm">
      {[
        { href: "/app/projects", label: "Active", on: !showArchived },
        {
          href: "/app/projects?view=archived",
          label: `Archived (${archived.length})`,
          on: showArchived,
        },
      ].map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.on ? "page" : undefined}
          className={`rounded-lg px-3 py-1.5 font-medium ${t.on ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );

  if (showArchived) {
    return (
      <>
        {tabs}
        {archived.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing archived.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {archived.map((p) => (
              <ProjectCard key={p.id} project={p} />
            ))}
          </ul>
        )}
      </>
    );
  }

  return (
    <>
      {tabs}
      <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8">
        <div className="grid min-w-[60rem] grid-cols-4 gap-3">
          {PIPELINE_STAGES.map((stage) => {
            const items = projects.filter((p) => p.stage === stage);
            return (
              <section
                key={stage}
                id={stage}
                aria-labelledby={`${stage}-heading`}
                className="scroll-mt-20 rounded-2xl bg-muted/70 p-2"
              >
                <h2
                  id={`${stage}-heading`}
                  className="flex items-center justify-between px-2 pt-1 pb-3 text-sm font-medium"
                >
                  <span className="flex items-center gap-2">
                    <StageDot stage={stage} />
                    {STAGE_LABELS[stage]}
                  </span>
                  <span className="text-muted-foreground tabular-nums">{items.length}</span>
                </h2>
                {items.length === 0 ? (
                  <p className="px-2 pb-3 text-xs text-muted-foreground">Nothing here.</p>
                ) : (
                  <ul className="space-y-2">
                    {items.map((p) => (
                      <ProjectCard key={p.id} project={p} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}

function ProjectCard({ project }: { project: ProjectListItem }) {
  const next = nextStage(project.stage);
  return (
    <li className="group relative rounded-xl border border-border bg-card p-3.5 shadow-[0_1px_0_rgb(16_24_40/0.04)] transition-colors hover:border-input">
      <Link
        href={`/app/projects/${project.id}`}
        className="block font-medium leading-snug after:absolute after:inset-0 after:rounded-xl group-hover:text-primary"
      >
        {project.title}
      </Link>
      <p className="mt-0.5 truncate text-sm text-muted-foreground">{project.clientName}</p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className={`text-xs ${project.eventDate ? "font-medium" : "text-muted-foreground"}`}>
          {formatEventDate(project.eventDate, "short")}
        </span>
        {next && (
          <form action={moveStageAction.bind(null, project.id)} className="relative z-10">
            <Button
              type="submit"
              name="stage"
              value={next}
              variant="ghost"
              size="xs"
              className="text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              aria-label={`Move ${project.title} to ${STAGE_LABELS[next]}`}
            >
              {STAGE_LABELS[next]}
              <ArrowRight data-icon="inline-end" />
            </Button>
          </form>
        )}
      </div>
      {project.status !== "active" && (
        <p className="mt-2 inline-block rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
          {STATUS_LABELS[project.status]}
        </p>
      )}
    </li>
  );
}
