import { Plus, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ContourSky } from "@/components/contour-sky";
import { ActivityTimeline } from "@/components/studio/activity-timeline";
import { DateTile } from "@/components/studio/date-tile";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { STAGE_BG, STAGE_TEXT, StageBadge } from "@/components/studio/stage-badge";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { listActivity } from "@/lib/crm/activity";
import { countProjectsByStage, listUpcomingProjects } from "@/lib/crm/projects";
import { PIPELINE_STAGES, STAGE_LABELS } from "@/lib/crm/stages";
import { greeting, longToday, todayIn } from "@/lib/format";
import { requireStudioContext } from "@/lib/session";
import { cn } from "@/lib/utils";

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
        <div className="grid max-w-4xl border border-border bg-card md:grid-cols-[1fr_14rem]">
          <div className="p-8 sm:p-10">
            <h2 className="type-display text-3xl">Your studio is ready</h2>
            <p className="mt-3 max-w-md leading-relaxed text-muted-foreground">
              Add the next person who gets in touch. Clientoro creates the client and a project at
              the start of your pipeline, ready for a proposal.
            </p>
            <div className="mt-8 flex flex-wrap gap-2">
              <Button asChild size="lg">
                <Link href="/app/inquiries/new">
                  <Plus data-icon="inline-start" strokeWidth={1.8} />
                  Add an inquiry
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/app/clients/new">
                  <UserPlus data-icon="inline-start" strokeWidth={1.6} />
                  Add a client
                </Link>
              </Button>
            </div>
          </div>
          <ContourSky id="welcome" className="hidden h-full w-full md:block" bands={7} seed={11} />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader context={longToday(tz)} title={`${greeting(tz)}, ${firstName}`} />

      <nav aria-label="Pipeline by stage" className="grid grid-cols-2 sm:grid-cols-4">
        {PIPELINE_STAGES.map((stage) => (
          <Link
            key={stage}
            href={`/app/projects#${stage}`}
            className={cn(
              "group flex h-36 flex-col justify-between p-4 transition-[filter] hover:brightness-[1.04]",
              STAGE_BG[stage],
              STAGE_TEXT[stage],
            )}
          >
            <span className="text-sm">{STAGE_LABELS[stage]}</span>
            <span className="type-display text-[3.5rem] leading-none tabular-nums">
              {counts[stage]}
            </span>
          </Link>
        ))}
      </nav>

      <div className="mt-16 grid gap-14 lg:grid-cols-[1fr_20rem]">
        <Section
          title="Coming up"
          action={
            <Link
              href="/app/projects"
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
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
            <ul className="divide-y divide-border border-y border-border">
              {upcoming.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/app/projects/${p.id}`}
                    className="group flex items-center gap-5 py-3 transition-colors hover:bg-card"
                  >
                    <DateTile date={p.eventDate} stage={p.stage} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[1.02rem] group-hover:underline group-hover:underline-offset-4">
                        {p.title}
                      </span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {p.clientName}
                      </span>
                    </span>
                    <span className="pr-2">
                      <StageBadge stage={p.stage} />
                    </span>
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
