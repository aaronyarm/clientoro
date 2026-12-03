import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { parseEncryptionKey } from "@/lib/crypto";
import { saveCalendarConnection } from "@/lib/scheduling/bookings";
import { exchangeGoogleCode } from "@/lib/scheduling/calendar";
import { googleConfig } from "@/lib/scheduling/server";
import { publicUrl } from "@/lib/public-url";
import { requireWritableStudio } from "@/lib/session";

const STATE_COOKIE = "clientoro_google_state";

function sameState(a: string | undefined, b: string | null): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Google sends the studio back here. The state cookie proves the request started in this browser. */
export async function GET(request: NextRequest) {
  const { user, workspace } = await requireWritableStudio();
  const back = (result: string) => {
    const response = NextResponse.redirect(publicUrl(`/app/scheduling?calendar=${result}`));
    response.cookies.delete({ name: STATE_COOKIE, path: "/api/google" });
    return response;
  };
  const config = googleConfig();
  const key = parseEncryptionKey(process.env.ENCRYPTION_KEY);
  if (!config || !key) return back("unavailable");
  const params = request.nextUrl.searchParams;
  if (!sameState(request.cookies.get(STATE_COOKIE)?.value, params.get("state"))) {
    return back("failed");
  }
  const code = params.get("code");
  if (!code) return back(params.get("error") === "access_denied" ? "cancelled" : "failed");
  try {
    const token = await exchangeGoogleCode(config, code);
    await saveCalendarConnection(getDb(), key, workspace.id, user.id, token);
  } catch (error) {
    console.error(
      "Google Calendar connection failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return back("failed");
  }
  return back("connected");
}
