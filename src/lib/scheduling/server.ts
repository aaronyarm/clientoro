import "server-only";
import { parseEncryptionKey } from "@/lib/crypto";
import { publicUrl } from "@/lib/public-url";
import type { CalendarAccess } from "./bookings";
import { googleCalendarFactory, type GoogleOAuthConfig } from "./calendar";

/**
 * Google Calendar is optional. It needs GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
 * and ENCRYPTION_KEY (to store the refresh token). Without them the scheduler
 * uses Clientoro's own bookings only.
 */
export function googleConfig(): GoogleOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || clientSecret.startsWith("change-me")) return null;
  if (!parseEncryptionKey(process.env.ENCRYPTION_KEY)) return null;
  return { clientId, clientSecret, redirectUri: publicUrl("/api/google/callback") };
}

/** What slot and booking code needs to read busy times, or null when Google isn't set up. */
export function calendarAccess(): CalendarAccess {
  const config = googleConfig();
  const key = parseEncryptionKey(process.env.ENCRYPTION_KEY);
  if (!config || !key) return null;
  return { key, factory: googleCalendarFactory(config) };
}
