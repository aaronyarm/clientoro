import { ArrowRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { moveStageAction } from "../actions";
import { LoadingText } from "@/components/studio/loading-text";
import { EmptyState, PageHeader } from "@/components/studio/page-header";
import { STAGE_BG } from "@/components/studio/stage-badge";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listProjects, type ProjectListItem } from "@/lib/crm/projects";
import { nextStage, PIPELINE_STAGES, STAGE_LABELS, STATUS_LABELS } from "@/lib/crm/stages";
import { formatEventDate } from "@/lib/format";
import { requireStudioContext } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Pipeline" };

export default function PipelinePage({ searchParams }: PageProps<"/app/projects">) {
  return (
    <>
      <PageHeader title="Pipeline" description="Every project, from first inquiry to delivery." />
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
              <Plus data-icon="inline-start" strokeWidth={1.8} />
              Add an inquiry
            </Link>
          </Button>
        }
      />
    );
  }

  const tabs = (
    <div className="mb-8 flex gap-6 border-b border-border text-sm">
      {[
        { href: "/app/projects", label: "Active", on: !showArchived },
        {
          href: "/app/projects?view=archived",
          label: `Archived`,
          count: archived.length,
          on: showArchived,
        },
      ].map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.on ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 pb-2.5",
            t.on
              ? "border-foreground text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="type-data ml-1.5 text-xs">{t.count}</span>}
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
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
        <div className="grid min-w-[60rem] grid-cols-4 gap-4">
          {PIPELINE_STAGES.map((stage) => {
            const items = projects.filter((p) => p.stage === stage);
            return (
              <section
                key={stage}
                id={stage}
                aria-labelledby={`${stage}-heading`}
                className="scroll-mt-24"
              >
                <div aria-hidden className={cn("h-2", STAGE_BG[stage])} />
                <h2
                  id={`${stage}-heading`}
                  className="flex items-baseline justify-between border-b border-border py-3 text-sm"
                >
                  <span className="font-medium">{STAGE_LABELS[stage]}</span>
                  <span className="type-data text-xs text-muted-foreground">{items.length}</span>
                </h2>
                {items.length === 0 ? (
                  <p className="py-4 text-xs text-muted-foreground">Nothing here.</p>
                ) : (
                  <ul className="mt-3 space-y-3">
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
    <li className="group relative border border-border bg-card p-4 transition-colors hover:border-foreground/40">
      <Link
        href={`/app/projects/${project.id}`}
        className="block leading-snug after:absolute after:inset-0 group-hover:underline group-hover:underline-offset-4"
      >
        {project.title}
      </Link>
      <p className="mt-1 truncate text-sm text-muted-foreground">{project.clientName}</p>
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
        <span
          className={cn("type-data text-[0.72rem]", !project.eventDate && "text-muted-foreground")}
        >
          {formatEventDate(project.eventDate, "short")}
        </span>
        {next && (
          <form action={moveStageAction.bind(null, project.id)} className="relative z-10">
            <button
              type="submit"
              name="stage"
              value={next}
              aria-label={`Move ${project.title} to ${STAGE_LABELS[next]}`}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              {STAGE_LABELS[next]}
              <ArrowRight className="size-3" strokeWidth={1.8} />
            </button>
          </form>
        )}
      </div>
      {project.status !== "active" && (
        <p className="mt-2 text-xs text-muted-foreground">{STATUS_LABELS[project.status]}</p>
      )}
    </li>
  );
}
