import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityTimeline } from "@/components/studio/activity-timeline";
import { LoadingText } from "@/components/studio/loading-text";
import { primaryLinkClass, secondaryLinkClass } from "@/components/studio/page-header";
import { StageBadge, STAGE_STYLES } from "@/components/studio/stage-badge";
import { getDb } from "@/db/client";
import { listActivity } from "@/lib/crm/activity";
import { countProjectsByStage, listUpcomingProjects } from "@/lib/crm/projects";
import { PIPELINE_STAGES, STAGE_LABELS } from "@/lib/crm/stages";
import { formatEventDate, todayIn } from "@/lib/format";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Studio" };

export default function StudioHomePage() {
  return (
    <Suspense fallback={<LoadingText>Loading your studio…</LoadingText>}>
      <StudioHome />
    </Suspense>
  );
}

async function StudioHome() {
  const { user, workspace } = await requireStudioContext();
  const db = getDb();
  const [counts, upcoming, activity] = await Promise.all([
    countProjectsByStage(db, workspace.id),
    listUpcomingProjects(db, workspace.id, todayIn(workspace.timezone)),
    listActivity(db, workspace.id, { limit: 12 }),
  ]);
  const firstName = user.name.split(" ")[0];
  const isEmpty = activity.length === 0;

  return (
    <>
      <p className="text-sm text-muted">{workspace.name}</p>
      <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight">
        {isEmpty ? `Welcome, ${firstName}.` : `Good to see you, ${firstName}.`}
      </h1>

      {isEmpty ? (
        <div className="mt-8 max-w-2xl rounded-2xl border border-line bg-white p-8">
          <h2 className="font-display text-xl font-semibold">Start with your next inquiry</h2>
          <p className="mt-2 text-muted">
            Add the person who got in touch and what they asked about. Clientoro creates the client
            and a project in your pipeline, ready for a proposal.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/app/inquiries/new" className={primaryLinkClass}>
              Add an inquiry
            </Link>
            <Link href="/app/clients/new" className={secondaryLinkClass}>
              Add a client only
            </Link>
          </div>
        </div>
      ) : (
        <>
          <section aria-label="Pipeline" className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {PIPELINE_STAGES.map((stage) => (
              <Link
                key={stage}
                href={`/app/projects#${stage}`}
                className="rounded-xl border border-line bg-white p-4 hover:border-ink/30"
              >
                <span
                  className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STAGE_STYLES[stage]}`}
                >
                  {STAGE_LABELS[stage]}
                </span>
                <span className="mt-3 block font-display text-3xl font-semibold">
                  {counts[stage]}
                </span>
                <span className="text-xs text-muted">
                  {counts[stage] === 1 ? "project" : "projects"}
                </span>
              </Link>
            ))}
          </section>

          <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_22rem]">
            <section aria-labelledby="upcoming-heading">
              <h2 id="upcoming-heading" className="font-display text-lg font-semibold">
                Coming up
              </h2>
              {upcoming.length === 0 ? (
                <p className="mt-3 text-sm text-muted">
                  No upcoming event dates. Add a date to a project to see it here.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-white">
                  {upcoming.map((p) => (
                    <li key={p.id}>
                      <Link
                        href={`/app/projects/${p.id}`}
                        className="flex items-center justify-between gap-4 p-4 hover:bg-paper"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{p.title}</span>
                          <span className="block truncate text-sm text-muted">
                            {p.clientName} · {formatEventDate(p.eventDate)}
                          </span>
                        </span>
                        <StageBadge stage={p.stage} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-labelledby="activity-heading">
              <h2 id="activity-heading" className="mb-4 font-display text-lg font-semibold">
                Recent activity
              </h2>
              <ActivityTimeline items={activity} timeZone={workspace.timezone} showContext />
            </section>
          </div>
        </>
      )}
    </>
  );
}
