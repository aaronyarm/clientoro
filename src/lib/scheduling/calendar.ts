/**
 * Busy times from a connected calendar. Google is the only provider; tests
 * use the memory one. Only free/busy is read: no event titles, no writes.
 */

export type BusyInterval = { start: Date; end: Date };

export interface CalendarProvider {
  busy(from: Date, to: Date): Promise<BusyInterval[]>;
}

/** Builds a provider from a stored refresh token. */
export type CalendarFactory = (refreshToken: string) => CalendarProvider;

export type GoogleOAuthConfig = { clientId: string; clientSecret: string; redirectUri: string };

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.freebusy",
];

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const FREEBUSY_URL = "https://www.googleapis.com/calendar/v3/freeBusy";

type Fetch = typeof fetch;

export function googleAuthUrl(config: GoogleOAuthConfig, state: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline",
    // Ask again so Google returns a refresh token even on a second connect.
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${AUTH_URL}?${params}`;
}

function emailFromIdToken(idToken: unknown): string | null {
  if (typeof idToken !== "string") return null;
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString());
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}

/** Swaps the authorisation code for a refresh token (and the account's email, for display). */
export async function exchangeGoogleCode(
  config: GoogleOAuthConfig,
  code: string,
  fetchImpl: Fetch = fetch,
): Promise<{ refreshToken: string; email: string | null }> {
  const response = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok || typeof body.refresh_token !== "string") {
    throw new Error(`Google token exchange failed (${response.status})`);
  }
  return { refreshToken: body.refresh_token, email: emailFromIdToken(body.id_token) };
}

export async function revokeGoogleToken(token: string, fetchImpl: Fetch = fetch): Promise<void> {
  await fetchImpl(REVOKE_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  });
}

export function googleCalendarFactory(
  config: GoogleOAuthConfig,
  fetchImpl: Fetch = fetch,
): CalendarFactory {
  return (refreshToken) => ({
    async busy(from, to) {
      const tokenResponse = await fetchImpl(TOKEN_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          refresh_token: refreshToken,
          grant_type: "refresh_token",
        }),
      });
      const token = (await tokenResponse.json().catch(() => ({}))) as Record<string, unknown>;
      if (!tokenResponse.ok || typeof token.access_token !== "string") {
        throw new Error(`Google token refresh failed (${tokenResponse.status})`);
      }
      const response = await fetchImpl(FREEBUSY_URL, {
        method: "POST",
        headers: {
          authorization: `Bearer ${token.access_token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          timeMin: from.toISOString(),
          timeMax: to.toISOString(),
          items: [{ id: "primary" }],
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        calendars?: Record<string, { busy?: { start: string; end: string }[] }>;
      };
      if (!response.ok) throw new Error(`Google free/busy failed (${response.status})`);
      return (body.calendars?.primary?.busy ?? [])
        .map((b) => ({ start: new Date(b.start), end: new Date(b.end) }))
        .filter((b) => !Number.isNaN(+b.start) && !Number.isNaN(+b.end));
    },
  });
}

/** For tests: busy times per refresh token. A token mapped to "error" throws. */
export function memoryCalendar() {
  const busyByToken = new Map<string, BusyInterval[] | "error">();
  const factory: CalendarFactory = (refreshToken) => ({
    async busy(from, to) {
      const busy = busyByToken.get(refreshToken) ?? [];
      if (busy === "error") throw new Error("calendar unavailable");
      return busy.filter((b) => b.start < to && b.end > from);
    },
  });
  return { factory, busyByToken };
}
