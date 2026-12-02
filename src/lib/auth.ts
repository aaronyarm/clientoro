import "server-only";
import { getDb } from "@/db/client";
import { createAuth, type Auth } from "./auth-config";
import { getDeployment } from "./deployment";

const globalForAuth = globalThis as unknown as { clientoroAuth?: Auth };

export function getAuth(): Auth {
  if (!globalForAuth.clientoroAuth) {
    const secret = process.env.BETTER_AUTH_SECRET;
    if (!secret || secret.length < 32 || secret.startsWith("change-me")) {
      throw new Error(
        "BETTER_AUTH_SECRET must be a random string of at least 32 characters (not the example value)",
      );
    }
    globalForAuth.clientoroAuth = createAuth({
      db: getDb(),
      baseURL: process.env.BETTER_AUTH_URL ?? process.env.APP_URL ?? "http://localhost:3000",
      secret,
      deployment: getDeployment(),
      allowSignup: process.env.ALLOW_SIGNUP === "true",
      production: process.env.NODE_ENV === "production",
    });
  }
  return globalForAuth.clientoroAuth;
}
