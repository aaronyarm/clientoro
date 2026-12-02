import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bookings, projects } from "@/db/schema";
import type { AnyDb } from "@/db/types";
import { parseEncryptionKey } from "@/lib/crypto";
import { createTestDb } from "@/test/db";
import { createWorkspace } from "@/test/factories";
import {
  availableSlots,
  bookSlot,
  cancelBooking,
  createBookingLink,
  disconnectCalendar,
  getCalendarConnection,
  saveCalendarConnection,
  updateBookingLink,
  BOOKING_LIMIT,
  type BookingLinkInput,
} from "./bookings";
import { bookingIcs } from "./ics";
import {
  exchangeGoogleCode,
  googleAuthUrl,
  googleCalendarFactory,
  memoryCalendar,
} from "./calendar";
import { blockFor, clashes, computeSlots, plainBusy, type SlotRules } from "./slots";

let db: AnyDb;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(() => close());

const key = parseEncryptionKey(randomBytes(32).toString("hex"))!;

const rules = (extra: Partial<SlotRules> = {}): SlotRules => ({
  durationMinutes: 60,
  bufferBeforeMinutes: 0,
  bufferAfterMinutes: 0,
  minNoticeHours: 0,
  maxDaysAhead: 7,
  timezone: "Europe/London",
  hours: [{ day: 1, start: "09:00", end: "12:00" }],
  ...extra,
});

// Monday 2027-03-22 08:00 UTC (GMT, before the clocks change on 28 March).
const MONDAY = new Date("2027-03-22T08:00:00Z");

describe("slots", () => {
  it("offers working-hours slots in the link's time zone", () => {
    const days = computeSlots(rules(), MONDAY, []);
    expect(days[0]!.date).toBe("2027-03-22");
    expect(days[0]!.slots.map((s) => s.toISOString())).toEqual([
      "2027-03-22T09:00:00.000Z",
      "2027-03-22T09:30:00.000Z",
      "2027-03-22T10:00:00.000Z",
      "2027-03-22T10:30:00.000Z",
      "2027-03-22T11:00:00.000Z",
    ]);
  });

  it("follows the clock change: 9:00 London is 8:00 UTC after it", () => {
    const days = computeSlots(rules({ maxDaysAhead: 14 }), MONDAY, []);
    const after = days.find((d) => d.date === "2027-03-29")!;
    expect(after.slots[0]!.toISOString()).toBe("2027-03-29T08:00:00.000Z");
  });

  it("skips times that don't exist when the clocks go forward", () => {
    const sunday = rules({
      hours: [{ day: 0, start: "00:30", end: "03:00" }],
      durationMinutes: 30,
    });
    const day = computeSlots(sunday, new Date("2027-03-27T12:00:00Z"), []).find(
      (d) => d.date === "2027-03-28",
    )!;
    const local = day.slots.map((s) =>
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/London",
        hour: "2-digit",
        minute: "2-digit",
      }).format(s),
    );
    expect(local).toEqual(["00:30", "02:00", "02:30"]);
  });

  it("respects notice, buffers and busy times", () => {
    const withNotice = computeSlots(rules({ minNoticeHours: 2 }), MONDAY, []);
    expect(withNotice[0]!.slots[0]!.toISOString()).toBe("2027-03-22T10:00:00.000Z");

    const r = rules({ bufferAfterMinutes: 30 });
    const existing = blockFor(r, new Date("2027-03-22T09:00:00Z"));
    const slots = computeSlots(r, MONDAY, [existing])[0]!.slots.map((s) => s.toISOString());
    // 9:00-10:00 plus 30 minutes after: the next start is 10:30.
    expect(slots[0]).toBe("2027-03-22T10:30:00.000Z");

    const busy = plainBusy(new Date("2027-03-22T10:15:00Z"), new Date("2027-03-22T10:45:00Z"));
    const around = computeSlots(rules(), MONDAY, [busy])[0]!.slots.map((s) => s.toISOString());
    expect(around).toEqual(["2027-03-22T09:00:00.000Z", "2027-03-22T11:00:00.000Z"]);
  });

  it("doesn't stack buffers", () => {
    const r = rules({ bufferBeforeMinutes: 15, bufferAfterMinutes: 15 });
    const a = blockFor(r, new Date("2027-03-22T09:00:00Z"));
    expect(clashes(a, blockFor(r, new Date("2027-03-22T10:15:00Z")))).toBe(false);
    expect(clashes(a, blockFor(r, new Date("2027-03-22T10:10:00Z")))).toBe(true);
  });
});

const linkInput = (extra: Partial<BookingLinkInput> = {}): BookingLinkInput => ({
  title: "Intro call",
  description: null,
  durationMinutes: 60,
  bufferBeforeMinutes: 0,
  bufferAfterMinutes: 0,
  minNoticeHours: 0,
  maxDaysAhead: 14,
  timezone: "Europe/London",
  location: null,
  hours: [{ day: 1, start: "09:00", end: "17:00" }],
  createsProject: true,
  active: true,
  ...extra,
});

async function studioWithLink(extra: Partial<BookingLinkInput> = {}) {
  const { workspace, user } = await createWorkspace(db, { timezone: "Europe/London" });
  const link = await createBookingLink(db, workspace.id);
  await updateBookingLink(db, workspace.id, link.id, linkInput(extra));
  return { workspace, user, link };
}

let seq = 0;
let ipSeq = 0;
/** Each booking from its own address, so the rate limit doesn't interfere. */
const at = () => ({ ip: `192.0.2.${++ipSeq}`, now: MONDAY });
const person = (start: string) => ({
  start,
  name: `Client ${++seq}`,
  email: `client-booking-${seq}@example.com`,
  notes: null,
});

describe("bookings", () => {
  it("never lets two overlapping bookings both succeed", async () => {
    const { workspace, link } = await studioWithLink();
    const start = "2027-03-22T10:00:00.000Z";
    const results = await Promise.all([
      bookSlot(db, link.token, person(start), null, at()),
      bookSlot(db, link.token, person("2027-03-22T10:30:00.000Z"), null, at()),
      bookSlot(db, link.token, person(start), null, at()),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.reason === "taken")).toHaveLength(2);
    const rows = await db.select().from(bookings).where(eq(bookings.workspaceId, workspace.id));
    expect(rows).toHaveLength(1);
    // A booking opens a project in the inquiry stage.
    const ok = results.find((r) => r.ok)!;
    const [project] = await db
      .select()
      .from(projects)
      .where(eq(projects.id, ok.ok ? ok.projectId! : ""));
    expect(project!.stage).toBe("inquiry");
  });

  it("allows back-to-back bookings and blocks overlaps across the studio's links", async () => {
    const { workspace, link } = await studioWithLink();
    const second = await createBookingLink(db, workspace.id);
    await updateBookingLink(db, workspace.id, second.id, linkInput({ durationMinutes: 30 }));
    const secondToken = second.token;

    expect(
      (await bookSlot(db, link.token, person("2027-03-22T10:00:00.000Z"), null, at())).ok,
    ).toBe(true);
    expect(
      (await bookSlot(db, link.token, person("2027-03-22T11:00:00.000Z"), null, at())).ok,
    ).toBe(true);
    expect(await bookSlot(db, secondToken, person("2027-03-22T10:30:00.000Z"), null, at())).toEqual(
      { ok: false, reason: "taken" },
    );
    expect(
      (await bookSlot(db, secondToken, person("2027-03-22T12:00:00.000Z"), null, at())).ok,
    ).toBe(true);
  });

  it("refuses times the server doesn't offer, and frees a slot when cancelled", async () => {
    const { workspace, user, link } = await studioWithLink();
    for (const start of [
      "2027-03-22T10:07:00.000Z", // off the grid
      "2027-03-22T07:00:00.000Z", // past
      "2027-03-22T16:30:00.000Z", // runs past 17:00
      "2027-03-23T10:00:00.000Z", // Tuesday: closed
    ]) {
      expect(await bookSlot(db, link.token, person(start), null, at())).toEqual({
        ok: false,
        reason: "taken",
      });
    }
    const booked = await bookSlot(db, link.token, person("2027-03-22T13:00:00.000Z"), null, at());
    expect(booked.ok).toBe(true);
    if (!booked.ok) return;
    expect(await cancelBooking(db, workspace.id, user.id, booked.bookingId)).not.toBeNull();
    expect(
      (await bookSlot(db, link.token, person("2027-03-22T13:00:00.000Z"), null, at())).ok,
    ).toBe(true);
  });

  it("hides Google busy times, and falls back to its own bookings when disconnected", async () => {
    const { workspace, user, link } = await studioWithLink();
    const calendar = memoryCalendar();
    const access = { key, factory: calendar.factory };
    await saveCalendarConnection(db, key, workspace.id, user.id, {
      refreshToken: "refresh-google-test",
      email: "studio@example.com",
    });
    expect((await getCalendarConnection(db, workspace.id))!.refreshTokenEncrypted).not.toContain(
      "refresh-google-test",
    );
    calendar.busyByToken.set("refresh-google-test", [
      { start: new Date("2027-03-22T14:00:00Z"), end: new Date("2027-03-22T15:00:00Z") },
    ]);
    const has = async (iso: string) =>
      (await availableSlots(db, (await refreshed(workspace.id, link.id))!, access, MONDAY)).days
        .flatMap((d) => d.slots)
        .some((s) => s.toISOString() === iso);
    expect(await has("2027-03-22T14:00:00.000Z")).toBe(false);
    expect(
      await bookSlot(db, link.token, person("2027-03-22T14:00:00.000Z"), access, at()),
    ).toEqual({
      ok: false,
      reason: "taken",
    });

    // Google down: own bookings only, and the page says so.
    calendar.busyByToken.set("refresh-google-test", "error");
    const down = await availableSlots(
      db,
      (await refreshed(workspace.id, link.id))!,
      access,
      MONDAY,
    );
    expect(down.calendarError).toBe(true);
    calendar.busyByToken.set("refresh-google-test", [
      { start: new Date("2027-03-22T14:00:00Z"), end: new Date("2027-03-22T15:00:00Z") },
    ]);

    expect(await disconnectCalendar(db, key, workspace.id)).toBe("refresh-google-test");
    expect(await has("2027-03-22T14:00:00.000Z")).toBe(true);
  });
});

describe("booking limits", () => {
  it("limits bookings per sender, including senders with no IP", async () => {
    const { link } = await studioWithLink();
    const starts = ["09:00", "10:00", "11:00", "12:00"].map((t) => `2027-03-22T${t}:00.000Z`);
    for (const start of starts.slice(0, BOOKING_LIMIT)) {
      expect(
        (await bookSlot(db, link.token, person(start), null, { ip: null, now: MONDAY })).ok,
      ).toBe(true);
    }
    expect(
      await bookSlot(db, link.token, person(starts[BOOKING_LIMIT]!), null, {
        ip: null,
        now: MONDAY,
      }),
    ).toEqual({ ok: false, reason: "rate_limited" });
    expect((await bookSlot(db, link.token, person(starts[BOOKING_LIMIT]!), null, at())).ok).toBe(
      true,
    );
  });
});

describe("calendar invite", () => {
  it("escapes text and uses UTC times", () => {
    const ics = bookingIcs({
      uid: "abc",
      start: new Date("2027-03-22T09:00:00Z"),
      end: new Date("2027-03-22T10:00:00Z"),
      summary: "Intro call, with Northlight; studio",
      location: "Line one\nLine two",
      now: new Date("2027-03-01T00:00:00Z"),
    });
    expect(ics).toContain("DTSTART:20270322T090000Z\r\n");
    expect(ics).toContain("SUMMARY:Intro call\\, with Northlight\\; studio");
    expect(ics).toContain("LOCATION:Line one\\nLine two");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});

async function refreshed(workspaceId: string, id: string) {
  const { getBookingLink } = await import("./bookings");
  return getBookingLink(db, workspaceId, id);
}

describe("Google OAuth", () => {
  const config = {
    clientId: "client-id",
    clientSecret: "client-secret",
    redirectUri: "https://app.test/cb",
  };

  it("asks for free/busy only, offline", () => {
    const url = new URL(googleAuthUrl(config, "state123"));
    expect(url.searchParams.get("scope")).toBe(
      "openid email https://www.googleapis.com/auth/calendar.freebusy",
    );
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("state")).toBe("state123");
  });

  it("exchanges the code and reads busy times", async () => {
    const idToken = `x.${Buffer.from(JSON.stringify({ email: "studio@example.com" })).toString("base64url")}.y`;
    const calls: string[] = [];
    const fakeFetch = (async (url: string | URL, init?: RequestInit) => {
      calls.push(String(url));
      const body = String(init?.body ?? "");
      if (String(url).endsWith("/token") && body.includes("authorization_code")) {
        return Response.json({ refresh_token: "r1", id_token: idToken, access_token: "a0" });
      }
      if (String(url).endsWith("/token")) return Response.json({ access_token: "a1" });
      expect((init?.headers as Record<string, string>).authorization).toBe("Bearer a1");
      return Response.json({
        calendars: {
          primary: { busy: [{ start: "2027-03-22T14:00:00Z", end: "2027-03-22T15:00:00Z" }] },
        },
      });
    }) as typeof fetch;
    expect(await exchangeGoogleCode(config, "code", fakeFetch)).toEqual({
      refreshToken: "r1",
      email: "studio@example.com",
    });
    const busy = await googleCalendarFactory(
      config,
      fakeFetch,
    )("r1").busy(MONDAY, new Date("2027-03-23T00:00:00Z"));
    expect(busy).toEqual([
      { start: new Date("2027-03-22T14:00:00Z"), end: new Date("2027-03-22T15:00:00Z") },
    ]);
    expect(calls.at(-1)).toContain("freeBusy");
  });
});
