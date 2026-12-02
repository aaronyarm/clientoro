import { ExternalLink, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { removeBookingLinkAction, updateBookingLinkAction } from "../../forms-actions";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { CopyLink } from "@/components/studio/copy-link";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getDb } from "@/db/client";
import { publicUrl } from "@/lib/public-url";
import { getBookingLink } from "@/lib/scheduling/bookings";
import { WEEKDAYS } from "@/lib/scheduling/slots";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Booking link" };

export default function BookingLinkPage({ params }: PageProps<"/app/scheduling/[linkId]">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <BookingLinkEditor params={params} />
    </Suspense>
  );
}

// Monday first, as most studios plan their week.
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const selectClass = "h-10 w-full border border-input bg-card px-3 text-sm";

async function BookingLinkEditor({
  params,
}: {
  params: PageProps<"/app/scheduling/[linkId]">["params"];
}) {
  const { workspace } = await requireStudioContext();
  const { linkId } = await params;
  const link = await getBookingLink(getDb(), workspace.id, linkId);
  if (!link) notFound();
  const zones = Intl.supportedValuesOf("timeZone");
  if (!zones.includes(link.timezone)) zones.unshift(link.timezone);

  return (
    <>
      <PageHeader
        back={{ href: "/app/scheduling", label: "Bookings" }}
        context="Booking link"
        title={link.title}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/b/${link.token}`} target="_blank">
                <ExternalLink data-icon="inline-start" strokeWidth={1.6} />
                Open the page
              </Link>
            </Button>
            <ConfirmAction
              trigger={
                <Button variant="ghost">
                  <Trash2 data-icon="inline-start" strokeWidth={1.6} />
                  Delete
                </Button>
              }
              title={`Delete ${link.title}?`}
              description="The page stops taking bookings. If it already has bookings, it's switched off instead, so they stay in your history."
              confirmLabel="Delete"
              pendingLabel="Deleting…"
              destructive
              action={removeBookingLinkAction.bind(null, link.id)}
            />
          </>
        }
      />
      <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
        <ActionForm
          action={updateBookingLinkAction.bind(null, link.id)}
          className="min-w-0 space-y-14"
        >
          <Section title="The meeting">
            <div className="space-y-5">
              <Field name="title" label="Name" defaultValue={link.title} required />
              <Field
                name="description"
                label="Description"
                multiline
                rows={3}
                defaultValue={link.description ?? ""}
              />
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  name="durationMinutes"
                  label="Length (minutes)"
                  type="number"
                  min={5}
                  max={480}
                  step={5}
                  defaultValue={link.durationMinutes}
                />
                <Field
                  name="location"
                  label="Where"
                  defaultValue={link.location ?? ""}
                  placeholder="Video call link, phone or address"
                />
              </div>
            </div>
          </Section>
          <Section title="When you're available">
            <div className="space-y-5">
              <div>
                <Label htmlFor="timezone" className="mb-2">
                  Time zone
                </Label>
                <select
                  id="timezone"
                  name="timezone"
                  defaultValue={link.timezone}
                  className={selectClass}
                >
                  {zones.map((z) => (
                    <option key={z} value={z}>
                      {z.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </div>
              <fieldset>
                <legend className="mb-3 text-sm font-medium">Working hours</legend>
                <div className="divide-y divide-border border-y border-border">
                  {DAY_ORDER.map((day) => {
                    const hours = link.hours.find((h) => h.day === day);
                    return (
                      <div
                        key={day}
                        className="grid grid-cols-[8rem_1fr] items-center gap-4 py-2.5 sm:grid-cols-[10rem_1fr]"
                      >
                        <label className="flex items-center gap-2.5 text-sm">
                          <input
                            type="checkbox"
                            name={`day${day}`}
                            defaultChecked={Boolean(hours)}
                            className="size-4 accent-[var(--primary)]"
                          />
                          {WEEKDAYS[day]}
                        </label>
                        <div className="flex items-center gap-2 text-sm">
                          <input
                            type="time"
                            name={`start${day}`}
                            aria-label={`${WEEKDAYS[day]} from`}
                            defaultValue={hours?.start ?? "09:00"}
                            className="type-data h-9 border border-input bg-card px-2 text-sm"
                          />
                          <span className="text-muted-foreground">to</span>
                          <input
                            type="time"
                            name={`end${day}`}
                            aria-label={`${WEEKDAYS[day]} until`}
                            defaultValue={hours?.end ?? "17:00"}
                            className="type-data h-9 border border-input bg-card px-2 text-sm"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </fieldset>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  name="bufferBeforeMinutes"
                  label="Free time before (minutes)"
                  type="number"
                  min={0}
                  max={240}
                  step={5}
                  defaultValue={link.bufferBeforeMinutes}
                />
                <Field
                  name="bufferAfterMinutes"
                  label="Free time after (minutes)"
                  type="number"
                  min={0}
                  max={240}
                  step={5}
                  defaultValue={link.bufferAfterMinutes}
                />
                <Field
                  name="minNoticeHours"
                  label="Minimum notice (hours)"
                  type="number"
                  min={0}
                  max={720}
                  defaultValue={link.minNoticeHours}
                />
                <Field
                  name="maxDaysAhead"
                  label="Bookable up to (days ahead)"
                  type="number"
                  min={1}
                  max={365}
                  defaultValue={link.maxDaysAhead}
                />
              </div>
              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  name="createsProject"
                  defaultChecked={link.createsProject}
                  className="mt-0.5 size-4 accent-[var(--primary)]"
                />
                <span>
                  Open a project for each booking
                  <span className="block text-xs text-muted-foreground">
                    In the Inquiry stage. Turn off for meetings with existing clients.
                  </span>
                </span>
              </label>
              <label className="flex items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={link.active}
                  className="size-4 accent-[var(--primary)]"
                />
                Taking bookings
              </label>
            </div>
          </Section>
          <SubmitButton>Save booking link</SubmitButton>
        </ActionForm>
        <aside>
          <Section title="Share">
            <CopyLink url={publicUrl(`/b/${link.token}`)} label="Booking page" />
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Slots run every {link.durationMinutes <= 15 ? 15 : 30} minutes inside your hours, and
              never overlap your other bookings, on any link.
            </p>
          </Section>
        </aside>
      </div>
    </>
  );
}
