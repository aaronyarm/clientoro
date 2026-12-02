import { CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  cancelBookingAction,
  createBookingLinkAction,
  disconnectCalendarAction,
} from "../forms-actions";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Panel, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import {
  getCalendarConnection,
  listBookingLinks,
  listUpcomingBookings,
} from "@/lib/scheduling/bookings";
import { formatSlot } from "@/lib/scheduling/ics";
import { googleConfig } from "@/lib/scheduling/server";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Bookings" };

export default function SchedulingPage({ searchParams }: PageProps<"/app/scheduling">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <Scheduling searchParams={searchParams} />
    </Suspense>
  );
}

const CALENDAR_MESSAGES: Record<string, string> = {
  connected: "Google Calendar connected. Busy times now hide booking slots.",
  failed:
    "Google Calendar didn't connect. Try again; if it keeps failing, check the server's Google settings.",
  cancelled: "Google Calendar wasn't connected.",
  unavailable: "Google Calendar isn't set up on this server.",
};

async function Scheduling({
  searchParams,
}: {
  searchParams: PageProps<"/app/scheduling">["searchParams"];
}) {
  const { workspace } = await requireStudioContext();
  const { calendar } = await searchParams;
  const db = getDb();
  const [links, upcoming, connection] = await Promise.all([
    listBookingLinks(db, workspace.id),
    listUpcomingBookings(db, workspace.id),
    getCalendarConnection(db, workspace.id),
  ]);
  const googleReady = googleConfig() !== null;
  const message = typeof calendar === "string" ? CALENDAR_MESSAGES[calendar] : undefined;

  return (
    <>
      <PageHeader
        title="Bookings"
        description="Booking links let clients pick a time that suits you both. Each booking lands in your pipeline."
        actions={
          <form action={createBookingLinkAction}>
            <Button type="submit">
              <CalendarPlus data-icon="inline-start" strokeWidth={1.6} />
              New booking link
            </Button>
          </form>
        }
      />
      {message && (
        <p role="status" className="mb-10 border-l-2 border-primary bg-card px-5 py-4 text-sm">
          {message}
        </p>
      )}
      <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-14">
          <Section title="Coming up">
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No bookings yet. Share a booking link and new ones appear here.
              </p>
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {upcoming.map((b) => (
                  <li key={b.id} className="grid grid-cols-[1fr_auto] items-start gap-4 py-4">
                    <div className="min-w-0">
                      <p className="type-data text-sm">
                        {formatSlot(b.startsAt, workspace.timezone, false)}
                      </p>
                      <p className="mt-1 truncate">
                        {b.projectId ? (
                          <Link href={`/app/projects/${b.projectId}`} className="hover:underline">
                            {b.name}
                          </Link>
                        ) : (
                          <Link href={`/app/clients/${b.clientId}`} className="hover:underline">
                            {b.name}
                          </Link>
                        )}
                        <span className="text-muted-foreground">, {b.linkTitle}</span>
                      </p>
                      {b.notes && (
                        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{b.notes}</p>
                      )}
                    </div>
                    <ConfirmAction
                      trigger={
                        <Button variant="ghost" size="sm">
                          Cancel
                        </Button>
                      }
                      title={`Cancel the booking with ${b.name}?`}
                      description="The time opens up again on your booking page. Clientoro doesn't email the client: let them know yourself."
                      confirmLabel="Cancel booking"
                      cancelLabel="Keep it"
                      pendingLabel="Cancelling…"
                      destructive
                      action={cancelBookingAction.bind(null, b.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Booking links">
            {links.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Make a link for each kind of meeting: an intro call, a planning session, a shoot.
              </p>
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {links.map((link) => (
                  <li key={link.id}>
                    <Link
                      href={`/app/scheduling/${link.id}`}
                      className="group grid grid-cols-[1fr_auto] items-baseline gap-4 py-4 pr-2 transition-colors hover:bg-card"
                    >
                      <span className="min-w-0">
                        <span className="block truncate group-hover:underline group-hover:underline-offset-4">
                          {link.title}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {link.durationMinutes} minutes{link.location ? `, ${link.location}` : ""}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-2 text-xs">
                        <span
                          aria-hidden
                          className={link.active ? "size-2.5 bg-indigo" : "size-2.5 bg-mauve"}
                        />
                        {link.active ? "Open" : "Off"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
        <aside>
          <Section title="Google Calendar">
            <Panel className="p-4 text-sm leading-relaxed">
              {!googleReady ? (
                <p className="text-muted-foreground">
                  Not set up on this server. Bookings still never overlap each other. To hide times
                  when you&apos;re busy elsewhere, whoever runs the server adds Google OAuth keys
                  (see <span className="type-data text-xs">docs/scheduling.md</span>).
                </p>
              ) : connection ? (
                <div className="space-y-4">
                  <p>
                    Connected{connection.accountEmail ? ` as ${connection.accountEmail}` : ""}. Busy
                    times on its main calendar hide booking slots. Clientoro only sees when
                    you&apos;re busy, never what.
                  </p>
                  <ConfirmAction
                    trigger={<Button variant="outline">Disconnect</Button>}
                    title="Disconnect Google Calendar?"
                    description="Booking pages will only avoid your Clientoro bookings, not other events in your calendar."
                    confirmLabel="Disconnect"
                    pendingLabel="Disconnecting…"
                    cancelLabel="Stay connected"
                    action={disconnectCalendarAction}
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-muted-foreground">
                    Connect your calendar so clients can&apos;t book times when you&apos;re busy.
                    Clientoro only reads free and busy times.
                  </p>
                  <Button asChild variant="outline">
                    <a href="/api/google/connect">Connect Google Calendar</a>
                  </Button>
                </div>
              )}
            </Panel>
          </Section>
        </aside>
      </div>
    </>
  );
}
