import { ArrowLeft, Clock, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { bookSlotAction } from "../../public-actions";
import { PortalNotice, PortalShell } from "@/components/portal/portal-shell";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { getDb } from "@/db/client";
import { availableSlots, getBookingOnLink, getLinkByToken } from "@/lib/scheduling/bookings";
import { formatSlot } from "@/lib/scheduling/ics";
import { calendarAccess } from "@/lib/scheduling/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Book a time" };

const DAYS_PER_PAGE = 5;

export default function BookingPage({ params, searchParams }: PageProps<"/b/[token]">) {
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <Booking params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Booking({
  params,
  searchParams,
}: {
  params: PageProps<"/b/[token]">["params"];
  searchParams: PageProps<"/b/[token]">["searchParams"];
}) {
  const { token } = await params;
  const query = await searchParams;
  const db = getDb();

  const bookedId = one(query.booked);
  if (bookedId) {
    const booked = await getBookingOnLink(db, token, bookedId);
    if (booked) {
      return (
        <PortalShell studioName={booked.studioName}>
          <h1 className="type-display mt-6 text-[2.4rem] sm:text-[3.25rem]">You&apos;re booked</h1>
          <div role="status" className="mt-8 max-w-xl border-l-2 border-primary bg-card px-5 py-5">
            <p className="font-medium">{booked.link.title}</p>
            <p className="type-data mt-2 text-sm">
              {formatSlot(booked.booking.startsAt, booked.link.timezone)}
            </p>
            {booked.link.location && (
              <p className="mt-2 text-sm text-muted-foreground">{booked.link.location}</p>
            )}
          </div>
          <p className="mt-6 max-w-xl text-sm leading-relaxed text-muted-foreground">
            A confirmation with a calendar invite is on its way to {booked.booking.email}. To change
            the time, reply to that email.
          </p>
        </PortalShell>
      );
    }
  }

  const found = await getLinkByToken(db, token);
  if (!found) {
    return (
      <PortalNotice title="This booking page isn't available">
        The studio may have switched it off. Contact them directly to arrange a time.
      </PortalNotice>
    );
  }
  const { link, studioName } = found;
  const { days } = await availableSlots(db, link, calendarAccess());
  const zone = link.timezone.replaceAll("_", " ");
  const time = (d: Date) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: link.timezone,
      hour: "numeric",
      minute: "2-digit",
    }).format(d);
  const dayLabel = (date: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      weekday: "long",
      month: "long",
      day: "numeric",
    }).format(new Date(`${date}T12:00:00Z`));

  const slotParam = one(query.slot);
  const chosen = slotParam
    ? days.flatMap((d) => d.slots).find((s) => s.toISOString() === slotParam)
    : undefined;
  const page = Math.max(0, Number(one(query.page) ?? 0) || 0);
  const shown = days.slice(page * DAYS_PER_PAGE, (page + 1) * DAYS_PER_PAGE);

  return (
    <PortalShell studioName={studioName}>
      <h1 className="type-display mt-6 text-[2.4rem] sm:text-[3.25rem]">{link.title}</h1>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="size-3.5" strokeWidth={1.6} />
          {link.durationMinutes} minutes
        </span>
        {link.location && (
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="size-3.5" strokeWidth={1.6} />
            {link.location}
          </span>
        )}
      </div>
      {link.description && (
        <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground">{link.description}</p>
      )}

      {chosen ? (
        <section className="mt-10 max-w-xl" aria-labelledby="confirm-heading">
          <Link
            href={`/b/${token}`}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" strokeWidth={1.6} />
            Pick another time
          </Link>
          <h2 id="confirm-heading" className="type-heading mt-6 border-t border-foreground/80 pt-3">
            Your details
          </h2>
          <p className="type-data mt-4 text-sm">{formatSlot(chosen, link.timezone)}</p>
          <ActionForm
            action={bookSlotAction.bind(null, token, chosen.toISOString())}
            className="mt-6 space-y-5"
          >
            {/* Left empty by people; bots that fill every field are turned away. */}
            <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <label>
                Leave this empty
                <input type="text" name="website" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            <Field name="name" label="Your name" autoComplete="name" required />
            <Field name="email" label="Email" type="email" autoComplete="email" required />
            <Field name="notes" label="Anything we should know? (optional)" multiline rows={3} />
            <SubmitButton pendingLabel="Booking…">Book this time</SubmitButton>
          </ActionForm>
        </section>
      ) : (
        <section className="mt-10" aria-labelledby="times-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-foreground/80 pt-3">
            <h2 id="times-heading" className="type-heading">
              Pick a time
            </h2>
            <p className="text-xs text-muted-foreground">Times are in {zone}</p>
          </div>
          {shown.length === 0 ? (
            <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
              No times are open right now. Contact {studioName} directly to arrange one.
            </p>
          ) : (
            <div className="mt-2 divide-y divide-border">
              {shown.map((day) => (
                <div key={day.date} className="grid gap-3 py-5 sm:grid-cols-[11rem_1fr]">
                  <h3 className="text-sm font-medium">{dayLabel(day.date)}</h3>
                  <ul className="flex flex-wrap gap-2">
                    {day.slots.map((slot) => (
                      <li key={slot.toISOString()}>
                        <Link
                          href={`/b/${token}?slot=${encodeURIComponent(slot.toISOString())}`}
                          className={cn(
                            "type-data inline-flex h-9 min-w-[5.5rem] items-center justify-center border border-border bg-card px-3 text-sm",
                            "hover:border-primary hover:bg-primary hover:text-primary-foreground",
                          )}
                        >
                          {time(slot)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          {(page > 0 || days.length > (page + 1) * DAYS_PER_PAGE) && (
            <nav className="mt-4 flex justify-between border-t border-border pt-4 text-sm">
              {page > 0 ? (
                <Link href={`/b/${token}?page=${page - 1}`} className="hover:underline">
                  Earlier dates
                </Link>
              ) : (
                <span />
              )}
              {days.length > (page + 1) * DAYS_PER_PAGE && (
                <Link href={`/b/${token}?page=${page + 1}`} className="hover:underline">
                  Later dates
                </Link>
              )}
            </nav>
          )}
        </section>
      )}
    </PortalShell>
  );
}
