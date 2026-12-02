import "server-only";
import { headers } from "next/headers";

/**
 * The signer's IP address and browser, for the audit trail. Behind a reverse
 * proxy, the first X-Forwarded-For entry is the client. Self-hosters should
 * run the app behind a proxy that sets it.
 */
export async function requestMeta() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || h.get("x-real-ip")?.trim() || null;
  const userAgent = h.get("user-agent")?.slice(0, 500) || null;
  return { ipAddress: ip ? ip.slice(0, 64) : null, userAgent };
}
