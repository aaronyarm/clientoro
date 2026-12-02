import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { moveStageAction } from "../actions";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, primaryLinkClass } from "@/components/studio/page-header";
import { STAGE_STYLES } from "@/components/studio/stage-badge";
import { getDb } from "@/db/client";
import { listProjects, type ProjectListItem } from "@/lib/crm/projects";
import { nextStage, PIPELINE_STAGES, STAGE_LABELS } from "@/lib/crm/stages";
import { formatEventDate } from "@/lib/format";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Pipeline" };

export default function PipelinePage({ searchParams }: PageProps<"/app/projects">) {
  return (
    <>
      <PageHeader
        title="Pipeline"
        description="Every project by stage. Move a project along when it progresses."
        actions={
          <Link href="/app/inquiries/new" className={primaryLinkClass}>
            New inquiry
          </Link>
        }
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
      <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
        <p className="font-medium">Your pipeline is empty.</p>
        <p className="mt-1 text-sm text-muted">Each inquiry you add starts here as a project.</p>
        <Link href="/app/inquiries/new" className={`${primaryLinkClass} mt-5`}>
          Add an inquiry
        </Link>
      </div>
    );
  }

  if (showArchived) {
    return (
      <>
        <Link href="/app/projects" className="text-sm text-muted hover:text-ink">
          ← Back to pipeline
        </Link>
        <h2 className="mt-4 font-display text-lg font-semibold">Archived projects</h2>
        {archived.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing archived.</p>
        ) : (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="grid min-w-[56rem] grid-cols-4 gap-4">
          {PIPELINE_STAGES.map((stage) => {
            const items = projects.filter((p) => p.stage === stage);
            return (
              <section
                key={stage}
                id={stage}
                aria-labelledby={`${stage}-heading`}
                className="scroll-mt-6"
              >
                <h2
                  id={`${stage}-heading`}
                  className="mb-3 flex items-center justify-between text-sm"
                >
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-medium ring-1 ring-inset ${STAGE_STYLES[stage]}`}
                  >
                    {STAGE_LABELS[stage]}
                  </span>
                  <span className="text-muted tabular-nums">{items.length}</span>
                </h2>
                {items.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">
                    No projects
                  </p>
                ) : (
                  <ul className="space-y-3">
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
      <p className="mt-6 text-sm text-muted">
        <Link href="/app/projects?view=archived" className="hover:text-ink">
          Archived projects ({archived.length})
        </Link>
      </p>
    </>
  );
}

function ProjectCard({ project }: { project: ProjectListItem }) {
  const next = nextStage(project.stage);
  return (
    <li className="rounded-xl border border-line bg-white p-4 shadow-[0_1px_0_rgba(0,0,0,0.02)]">
      <Link href={`/app/projects/${project.id}`} className="block font-medium hover:underline">
        {project.title}
      </Link>
      <p className="mt-0.5 truncate text-sm text-muted">{project.clientName}</p>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs">
        <span className={project.eventDate ? "text-ink" : "text-muted"}>
          {formatEventDate(project.eventDate, "short")}
        </span>
        {next && (
          <form action={moveStageAction.bind(null, project.id)}>
            <button
              type="submit"
              name="stage"
              value={next}
              className="rounded-md px-2 py-1 font-medium text-accent hover:bg-accent/10"
            >
              {STAGE_LABELS[next]} →
            </button>
          </form>
        )}
      </div>
      {project.status !== "active" && (
        <p className="mt-2 text-xs text-muted">
          {project.status === "on_hold" ? "On hold" : "Cancelled"}
        </p>
      )}
    </li>
  );
}
