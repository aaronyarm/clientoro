import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { googleAuthUrl } from "@/lib/scheduling/calendar";
import { googleConfig } from "@/lib/scheduling/server";
import { publicUrl } from "@/lib/public-url";
import { requireWritableStudio } from "@/lib/session";

/** Starts connecting the studio's Google Calendar (free/busy only). */
export async function GET() {
  await requireWritableStudio();
  const config = googleConfig();
  if (!config) return NextResponse.redirect(publicUrl("/app/scheduling?calendar=unavailable"));
  const state = randomBytes(24).toString("base64url");
  const response = NextResponse.redirect(googleAuthUrl(config, state));
  response.cookies.set("clientoro_google_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: publicUrl("/").startsWith("https://"),
    path: "/api/google",
    maxAge: 600,
  });
  return response;
}
