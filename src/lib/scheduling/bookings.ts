import { and, asc, count, eq, gt, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import {
  bookingLinks,
  bookings,
  calendarConnections,
  clients,
  projects,
  workspaces,
  type BookingLink,
  type WeeklyHours,
} from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { recordActivity } from "@/lib/crm/activity";
import { isUuid } from "@/lib/crm/validation";
import { decryptField, encryptField, type FieldKey } from "@/lib/crypto";
import { isPublicToken, newPublicToken } from "@/lib/esign/hash";
import { senderHash } from "@/lib/forms/forms";
import type { CalendarFactory } from "./calendar";
import {
  blockFor,
  clashes,
  computeSlots,
  defaultHours,
  isOpenSlot,
  parseTime,
  plainBusy,
  slotWindow,
  type Busy,
  type SlotDay,
} from "./slots";

// --- Booking links ----------------------------------------------------------

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const hoursSchema = z
  .array(z.object({ day: z.number().int().min(0).max(6), start: z.string(), end: z.string() }))
  .max(14)
  .refine(
    (hours) =>
      hours.every((h) => {
        const a = parseTime(h.start);
        const b = parseTime(h.end);
        return a !== null && b !== null && a < b;
      }),
    "Each day needs a start time before its end time.",
  );

export const bookingLinkInputSchema = z.object({
  title: z.string().trim().min(1, "Give it a name.").max(120),
  description: z.string().trim().max(1000).nullable(),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(5, "At least 5 minutes.")
    .max(480, "At most 8 hours."),
  bufferBeforeMinutes: z.coerce.number().int().min(0).max(240),
  bufferAfterMinutes: z.coerce.number().int().min(0).max(240),
  minNoticeHours: z.coerce.number().int().min(0).max(720),
  maxDaysAhead: z.coerce.number().int().min(1, "At least one day.").max(365),
  timezone: z.string().refine(isTimeZone, "Choose a time zone."),
  location: z.string().trim().max(300).nullable(),
  hours: hoursSchema,
  createsProject: z.boolean(),
  active: z.boolean(),
});
export type BookingLinkInput = z.infer<typeof bookingLinkInputSchema>;

export async function createBookingLink(db: AnyDb, workspaceId: string) {
  const [ws] = await db
    .select({ timezone: workspaces.timezone })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId));
  const [link] = await db
    .insert(bookingLinks)
    .values({
      workspaceId,
      title: "Intro call",
      description: "A short call to talk through your plans and answer questions.",
      timezone: ws?.timezone ?? "UTC",
      hours: defaultHours(),
      token: newPublicToken(),
    })
    .returning();
  return link!;
}

export async function listBookingLinks(db: AnyDb, workspaceId: string) {
  return db
    .select()
    .from(bookingLinks)
    .where(eq(bookingLinks.workspaceId, workspaceId))
    .orderBy(asc(bookingLinks.createdAt));
}

export async function getBookingLink(db: AnyDb, workspaceId: string, id: string) {
  if (!isUuid(id)) return null;
  const [link] = await db
    .select()
    .from(bookingLinks)
    .where(and(eq(bookingLinks.workspaceId, workspaceId), eq(bookingLinks.id, id)));
  return link ?? null;
}

export async function updateBookingLink(
  db: AnyDb,
  workspaceId: string,
  id: string,
  input: BookingLinkInput,
) {
  const [row] = await db
    .update(bookingLinks)
    .set({ ...input, hours: input.hours as WeeklyHours, updatedAt: new Date() })
    .where(and(eq(bookingLinks.workspaceId, workspaceId), eq(bookingLinks.id, id)))
    .returning({ id: bookingLinks.id });
  return Boolean(row);
}

/** Deletes a link with no bookings; one with bookings is switched off so its history stays. */
export async function removeBookingLink(db: AnyDb, workspaceId: string, id: string) {
  const [used] = await db
    .select({ n: count() })
    .from(bookings)
    .where(and(eq(bookings.workspaceId, workspaceId), eq(bookings.bookingLinkId, id)));
  const where = and(eq(bookingLinks.workspaceId, workspaceId), eq(bookingLinks.id, id));
  if ((used?.n ?? 0) > 0) {
    await db.update(bookingLinks).set({ active: false, updatedAt: new Date() }).where(where);
    return "deactivated" as const;
  }
  await db.delete(bookingLinks).where(where);
  return "deleted" as const;
}

export async function getLinkByToken(db: AnyDb, token: string) {
  if (!isPublicToken(token)) return null;
  const [row] = await db
    .select({ link: bookingLinks, studioName: workspaces.name })
    .from(bookingLinks)
    .innerJoin(workspaces, eq(workspaces.id, bookingLinks.workspaceId))
    .where(and(eq(bookingLinks.token, token), eq(bookingLinks.active, true)));
  return row ?? null;
}

// --- Calendar connection ----------------------------------------------------

export type CalendarAccess = { key: FieldKey; factory: CalendarFactory } | null;

export async function getCalendarConnection(db: AnyDb, workspaceId: string) {
  const [row] = await db
    .select()
    .from(calendarConnections)
    .where(eq(calendarConnections.workspaceId, workspaceId));
  return row ?? null;
}

export async function saveCalendarConnection(
  db: AnyDb,
  key: FieldKey,
  workspaceId: string,
  userId: string | null,
  token: { refreshToken: string; email: string | null },
) {
  const values = {
    workspaceId,
    connectedBy: userId,
    accountEmail: token.email,
    refreshTokenEncrypted: encryptField(key, token.refreshToken),
  };
  await db
    .insert(calendarConnections)
    .values(values)
    .onConflictDoUpdate({
      target: calendarConnections.workspaceId,
      set: { ...values, updatedAt: new Date() },
    });
}

/** Removes the connection and returns the refresh token so the caller can revoke it. */
export async function disconnectCalendar(db: AnyDb, key: FieldKey | null, workspaceId: string) {
  const [row] = await db
    .delete(calendarConnections)
    .where(eq(calendarConnections.workspaceId, workspaceId))
    .returning();
  if (!row || !key) return null;
  try {
    return decryptField(key, row.refreshTokenEncrypted);
  } catch {
    return null;
  }
}

/**
 * Busy times from the studio's calendar. When the calendar can't be read,
 * slots fall back to Clientoro's own bookings and `calendarError` is set:
 * a Google outage shouldn't close the studio's booking page.
 */
async function calendarBusy(
  db: AnyDb,
  access: CalendarAccess,
  workspaceId: string,
  from: Date,
  to: Date,
): Promise<{ busy: Busy[]; calendarError: boolean }> {
  if (!access) return { busy: [], calendarError: false };
  const row = await getCalendarConnection(db, workspaceId);
  if (!row) return { busy: [], calendarError: false };
  try {
    const token = decryptField(access.key, row.refreshTokenEncrypted);
    const intervals = await access.factory(token).busy(from, to);
    return { busy: intervals.map((b) => plainBusy(b.start, b.end)), calendarError: false };
  } catch {
    return { busy: [], calendarError: true };
  }
}

async function ownBusy(db: AnyDb, workspaceId: string, from: Date, to: Date): Promise<Busy[]> {
  const rows = await db
    .select({
      start: bookings.startsAt,
      end: bookings.endsAt,
      blockedFrom: bookings.blockedFrom,
      blockedUntil: bookings.blockedUntil,
    })
    .from(bookings)
    .where(
      and(
        eq(bookings.workspaceId, workspaceId),
        eq(bookings.status, "confirmed"),
        lt(bookings.blockedFrom, to),
        gt(bookings.blockedUntil, from),
      ),
    );
  return rows;
}

/** Margin around the visible window, so buffers at its edges count. */
const EDGE = 24 * 60 * 60_000;

export async function availableSlots(
  db: AnyDb,
  link: BookingLink,
  access: CalendarAccess,
  now = new Date(),
): Promise<{ days: SlotDay[]; calendarError: boolean }> {
  const { from, to } = slotWindow(link, now);
  const [own, external] = await Promise.all([
    ownBusy(db, link.workspaceId, new Date(from.getTime() - EDGE), new Date(to.getTime() + EDGE)),
    calendarBusy(db, access, link.workspaceId, from, to),
  ]);
  return {
    days: computeSlots(link, now, [...own, ...external.busy]),
    calendarError: external.calendarError,
  };
}

// --- Booking ----------------------------------------------------------------

export const bookingInputSchema = z.object({
  start: z.iso.datetime({ offset: true }),
  name: z.string().trim().min(1, "Enter your name.").max(200),
  email: z.email("Enter an email address like name@example.com.").max(320),
  notes: z.string().trim().max(2000).nullable(),
});
export type BookingInput = z.infer<typeof bookingInputSchema>;

export type BookingResult =
  | {
      ok: true;
      bookingId: string;
      workspaceId: string;
      projectId: string | null;
      clientId: string;
      start: Date;
      end: Date;
      link: BookingLink;
      studioName: string;
    }
  | { ok: false; reason: "not_found" | "taken" | "rate_limited" };

/** At most this many bookings per sender and studio in the window. */
export const BOOKING_LIMIT = 3;
export const BOOKING_WINDOW_MINUTES = 60;

/**
 * Books a slot. The start time is checked against the slots the server
 * computes, under a lock on the workspace row, so two bookings that overlap
 * (across all of the studio's links, buffers included) can't both succeed.
 */
export async function bookSlot(
  db: AnyDb,
  token: string,
  input: BookingInput,
  access: CalendarAccess,
  options: { ip: string | null; now?: Date },
): Promise<BookingResult> {
  const now = options.now ?? new Date();
  const found = await getLinkByToken(db, token);
  if (!found) return { ok: false, reason: "not_found" };
  const { link, studioName } = found;
  // One script shouldn't be able to fill a studio's calendar.
  const hash = senderHash(options.ip, link.workspaceId);
  const since = new Date(now.getTime() - BOOKING_WINDOW_MINUTES * 60_000);
  const [recent] = await db
    .select({ n: count() })
    .from(bookings)
    .where(and(eq(bookings.senderHash, hash), gte(bookings.createdAt, since)));
  if ((recent?.n ?? 0) >= BOOKING_LIMIT) return { ok: false, reason: "rate_limited" };
  const start = new Date(input.start);
  const block = blockFor(link, start);
  // Calendar busy times are read before the lock: never hold a lock across the network.
  const external = await calendarBusy(
    db,
    access,
    link.workspaceId,
    block.blockedFrom,
    block.blockedUntil,
  );
  if (external.busy.some((b) => clashes(block, b))) return { ok: false, reason: "taken" };

  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select id from workspaces where id = ${link.workspaceId} for update`);
      const own = await ownBusy(
        tx as unknown as AnyDb,
        link.workspaceId,
        new Date(block.blockedFrom.getTime() - EDGE),
        new Date(block.blockedUntil.getTime() + EDGE),
      );
      if (!isOpenSlot(link, now, own, start)) return { ok: false, reason: "taken" } as const;

      const email = input.email.toLowerCase();
      let [client] = await tx
        .select()
        .from(clients)
        .where(
          and(eq(clients.workspaceId, link.workspaceId), sql`lower(${clients.email}) = ${email}`),
        )
        .limit(1);
      if (!client) {
        [client] = await tx
          .insert(clients)
          .values({ workspaceId: link.workspaceId, name: input.name, email })
          .returning();
        await recordActivity(tx, link.workspaceId, {
          clientId: client!.id,
          kind: "client_created",
          data: { name: client!.name },
        });
      }
      let projectId: string | null = null;
      if (link.createsProject) {
        const [project] = await tx
          .insert(projects)
          .values({
            workspaceId: link.workspaceId,
            clientId: client!.id,
            title: `${link.title} with ${input.name}`.slice(0, 200),
            stage: "inquiry",
          })
          .returning();
        projectId = project!.id;
        await recordActivity(tx, link.workspaceId, {
          clientId: client!.id,
          projectId,
          kind: "project_created",
          data: { title: project!.title, stage: "inquiry" },
        });
      }
      const [booking] = await tx
        .insert(bookings)
        .values({
          workspaceId: link.workspaceId,
          bookingLinkId: link.id,
          clientId: client!.id,
          projectId,
          startsAt: block.start,
          endsAt: block.end,
          blockedFrom: block.blockedFrom,
          blockedUntil: block.blockedUntil,
          name: input.name,
          email,
          notes: input.notes,
          senderHash: hash,
          createdAt: now,
        })
        .returning();
      await recordActivity(tx, link.workspaceId, {
        clientId: client!.id,
        projectId,
        kind: "booking_created",
        data: {
          bookingId: booking!.id,
          title: link.title,
          startsAt: block.start.toISOString(),
          timezone: link.timezone,
        },
      });
      return {
        ok: true,
        bookingId: booking!.id,
        workspaceId: link.workspaceId,
        projectId,
        clientId: client!.id,
        start: block.start,
        end: block.end,
        link,
        studioName,
      } as const;
    });
  } catch (error) {
    // The unique index on (workspace, start) is the last line of defence.
    if (
      String(
        (error as { cause?: { code?: string } })?.cause?.code ?? (error as { code?: string }).code,
      ) === "23505"
    ) {
      return { ok: false, reason: "taken" };
    }
    throw error;
  }
}

export async function listUpcomingBookings(
  db: AnyDb,
  workspaceId: string,
  now = new Date(),
  limit = 50,
) {
  return db
    .select({
      id: bookings.id,
      startsAt: bookings.startsAt,
      endsAt: bookings.endsAt,
      name: bookings.name,
      email: bookings.email,
      notes: bookings.notes,
      projectId: bookings.projectId,
      clientId: bookings.clientId,
      linkTitle: bookingLinks.title,
      location: bookingLinks.location,
    })
    .from(bookings)
    .innerJoin(
      bookingLinks,
      and(
        eq(bookingLinks.workspaceId, bookings.workspaceId),
        eq(bookingLinks.id, bookings.bookingLinkId),
      ),
    )
    .where(
      and(
        eq(bookings.workspaceId, workspaceId),
        eq(bookings.status, "confirmed"),
        gt(bookings.endsAt, now),
      ),
    )
    .orderBy(asc(bookings.startsAt))
    .limit(limit);
}

export async function cancelBooking(
  db: AnyDb,
  workspaceId: string,
  actorId: string | null,
  bookingId: string,
) {
  if (!isUuid(bookingId)) return null;
  return db.transaction(async (tx) => {
    const now = new Date();
    const [booking] = await tx
      .update(bookings)
      .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
      .where(
        and(
          eq(bookings.workspaceId, workspaceId),
          eq(bookings.id, bookingId),
          eq(bookings.status, "confirmed"),
        ),
      )
      .returning();
    if (!booking) return null;
    await recordActivity(tx, workspaceId, {
      clientId: booking.clientId,
      projectId: booking.projectId,
      actorId,
      kind: "booking_cancelled",
      data: { bookingId: booking.id, startsAt: booking.startsAt.toISOString() },
    });
    return booking;
  });
}

/** The confirmation page after booking: only for a booking made through this link. */
export async function getBookingOnLink(db: AnyDb, token: string, bookingId: string) {
  if (!isPublicToken(token) || !isUuid(bookingId)) return null;
  const [row] = await db
    .select({ booking: bookings, link: bookingLinks, studioName: workspaces.name })
    .from(bookings)
    .innerJoin(
      bookingLinks,
      and(
        eq(bookingLinks.workspaceId, bookings.workspaceId),
        eq(bookingLinks.id, bookings.bookingLinkId),
      ),
    )
    .innerJoin(workspaces, eq(workspaces.id, bookings.workspaceId))
    .where(and(eq(bookingLinks.token, token), eq(bookings.id, bookingId)));
  return row ?? null;
}
