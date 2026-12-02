import { Plus, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityTimeline } from "@/components/studio/activity-timeline";
import { DateTile } from "@/components/studio/date-tile";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Panel, Section } from "@/components/studio/page-header";
import { STAGE_DOT, StageBadge, StageDot } from "@/components/studio/stage-badge";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listActivity } from "@/lib/crm/activity";
import { countProjectsByStage, listUpcomingProjects } from "@/lib/crm/projects";
import { PIPELINE_STAGES, STAGE_LABELS } from "@/lib/crm/stages";
import { greeting, longToday, todayIn } from "@/lib/format";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Today" };

export default function StudioHomePage() {
  return (
    <Suspense fallback={<LoadingText>Loading your studio</LoadingText>}>
      <StudioHome />
    </Suspense>
  );
}

async function StudioHome() {
  const { user, workspace } = await requireStudioContext();
  const db = getDb();
  const tz = workspace.timezone;
  const [counts, upcoming, activity] = await Promise.all([
    countProjectsByStage(db, workspace.id),
    listUpcomingProjects(db, workspace.id, todayIn(tz)),
    listActivity(db, workspace.id, { limit: 8 }),
  ]);
  const firstName = user.name.split(" ")[0];

  if (activity.length === 0) {
    return (
      <>
        <PageHeader context={longToday(tz)} title={`Welcome, ${firstName}`} />
        <Panel className="max-w-2xl overflow-hidden">
          <div className="p-8">
            <h2 className="type-heading text-2xl">Your studio is ready</h2>
            <p className="mt-2 max-w-md leading-relaxed text-muted-foreground">
              Add the next person who gets in touch. Clientoro creates the client and a project in
              your pipeline, ready for a proposal.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button asChild size="lg">
                <Link href="/app/inquiries/new">
                  <Plus data-icon="inline-start" />
                  Add an inquiry
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/app/clients/new">
                  <UserPlus data-icon="inline-start" />
                  Add a client
                </Link>
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-4 border-t border-border bg-muted/50">
            {PIPELINE_STAGES.map((stage) => (
              <div
                key={stage}
                className="flex items-center gap-2 px-4 py-3 text-xs text-muted-foreground"
              >
                <StageDot stage={stage} />
                {STAGE_LABELS[stage]}
              </div>
            ))}
          </div>
        </Panel>
      </>
    );
  }

  const total = PIPELINE_STAGES.reduce((n, s) => n + counts[s], 0);

  return (
    <>
      <PageHeader context={longToday(tz)} title={`${greeting(tz)}, ${firstName}`} />

      <Panel className="overflow-hidden">
        <div className="flex h-1.5" aria-hidden>
          {PIPELINE_STAGES.map((stage) =>
            counts[stage] > 0 ? (
              <span key={stage} className={STAGE_DOT[stage]} style={{ flexGrow: counts[stage] }} />
            ) : null,
          )}
          {total === 0 && <span className="flex-1 bg-muted" />}
        </div>
        <div className="grid grid-cols-2 divide-border sm:grid-cols-4 sm:divide-x">
          {PIPELINE_STAGES.map((stage) => (
            <Link
              key={stage}
              href={`/app/projects#${stage}`}
              className="group px-5 py-4 outline-none hover:bg-muted/50 focus-visible:bg-muted/60"
            >
              <span className="flex items-center gap-2 text-sm text-muted-foreground group-hover:text-foreground">
                <StageDot stage={stage} />
                {STAGE_LABELS[stage]}
              </span>
              <span className="type-display mt-2 block text-[2.6rem] tabular-nums">
                {counts[stage]}
              </span>
            </Link>
          ))}
        </div>
      </Panel>

      <div className="mt-12 grid gap-12 lg:grid-cols-[1fr_20rem]">
        <Section
          title="Coming up"
          action={
            <Link
              href="/app/projects"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Open pipeline
            </Link>
          }
        >
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No upcoming event dates. Add a date to a project and it shows up here.
            </p>
          ) : (
            <ul className="space-y-2">
              {upcoming.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/app/projects/${p.id}`}
                    className="flex items-center gap-4 rounded-2xl border border-border bg-card p-3 pr-4 transition-colors hover:border-input"
                  >
                    <DateTile date={p.eventDate} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{p.title}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {p.clientName}
                      </span>
                    </span>
                    <StageBadge stage={p.stage} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Recent activity">
          <ActivityTimeline items={activity} timeZone={tz} showContext />
        </Section>
      </div>
    </>
  );
}
