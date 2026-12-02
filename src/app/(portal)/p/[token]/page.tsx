import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BookingsList } from "@/components/portal/bookings-list";
import { clientStatus } from "@/components/portal/client-status";
import { PortalRefusal } from "@/components/portal/portal-gate";
import { PortalShell } from "@/components/portal/portal-shell";
import { Section } from "@/components/studio/page-header";
import { StageSwatch } from "@/components/studio/stage-badge";
import { getDb } from "@/db/client";
import { STAGE_LABELS } from "@/lib/crm/stages";
import { formatEventDate } from "@/lib/format";
import { resolvePortalToken } from "@/lib/portal/access";
import { listPortalBookings, listPortalDocuments, listPortalProjects } from "@/lib/portal/data";

export const metadata: Metadata = { title: "Your portal" };

export default function PortalHome({ params }: PageProps<"/p/[token]">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <Home params={params} />
    </Suspense>
  );
}

async function Home({ params }: { params: PageProps<"/p/[token]">["params"] }) {
  const { token } = await params;
  const db = getDb();
  const lookup = await resolvePortalToken(db, token);
  if (lookup.status !== "ok") return <PortalRefusal lookup={lookup} token={token} />;
  const { access } = lookup;
  const [projects, bookings] = await Promise.all([
    listPortalProjects(db, access),
    listPortalBookings(db, access),
  ]);
  const waiting = await Promise.all(
    projects.map(
      async (p) =>
        (await listPortalDocuments(db, access, p.id)).filter((d) => clientStatus(d).waiting).length,
    ),
  );
  const until = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric" }).format(
    access.expiresAt,
  );

  return (
    <PortalShell studioName={access.workspace.name}>
      <p className="mt-6 text-sm text-muted-foreground">For {access.client.name}</p>
      <h1 className="type-display mt-3 text-[2.6rem] sm:text-[3.5rem]">Your projects</h1>

      <div className="mt-10 space-y-12">
        {projects.length === 0 ? (
          <p className="leading-relaxed text-muted-foreground">
            Nothing here yet. When {access.workspace.name} sends a proposal, contract or invoice, it
            appears on this page.
          </p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {projects.map((p, i) => (
              <li key={p.id}>
                <Link
                  href={`/p/${token}/projects/${p.id}`}
                  className="group grid grid-cols-[auto_1fr_auto] items-center gap-4 py-4 pr-1 transition-colors hover:bg-card"
                >
                  <StageSwatch stage={p.stage} className="size-3" />
                  <span className="min-w-0">
                    <span className="block truncate text-lg group-hover:underline group-hover:underline-offset-4">
                      {p.title}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {STAGE_LABELS[p.stage]}
                      {p.eventDate && <>, {formatEventDate(p.eventDate)}</>}
                      {waiting[i]! > 0 && (
                        <>
                          ,{" "}
                          <span className="text-foreground">
                            {waiting[i] === 1 ? "one thing" : `${waiting[i]} things`} waiting for
                            you
                          </span>
                        </>
                      )}
                    </span>
                  </span>
                  <ArrowRight className="size-4 text-muted-foreground" strokeWidth={1.6} />
                </Link>
              </li>
            ))}
          </ul>
        )}

        {bookings.length > 0 && (
          <Section title="Coming up">
            <BookingsList bookings={bookings} />
          </Section>
        )}

        <p className="text-xs leading-relaxed text-muted-foreground">
          This page is private to you; please don&apos;t forward the link. It works until {until}.
        </p>
      </div>
    </PortalShell>
  );
}
