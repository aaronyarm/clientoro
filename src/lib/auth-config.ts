import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import * as schema from "@/db/schema";
import type { AnyDb } from "@/db/types";
import type { Deployment } from "./deployment";
import { ensureWorkspaceForUser, isSignupOpen } from "./workspaces";

export type AuthOptions = {
  db: AnyDb;
  baseURL: string;
  secret: string;
  deployment: Deployment;
  allowSignup: boolean;
  production: boolean;
};

export function createAuth(opts: AuthOptions) {
  const { db, deployment } = opts;
  // Secure cookies whenever the app is served over HTTPS. A self-host on plain
  // http (for example a LAN address) would otherwise never keep a session.
  const secureCookies = opts.baseURL.startsWith("https://");
  return betterAuth({
    appName: "Clientoro",
    baseURL: opts.baseURL,
    secret: opts.secret,
    database: drizzleAdapter(db, { provider: "pg", schema, usePlural: true }),
    advanced: {
      database: { generateId: "uuid" },
      useSecureCookies: secureCookies,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: secureCookies },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      autoSignIn: true,
    },
    rateLimit: { enabled: opts.production },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const open = await isSignupOpen(db, {
              deployment,
              allowSignup: opts.allowSignup,
            });
            if (!open) {
              throw new APIError("FORBIDDEN", {
                message: "Sign-up is closed on this server. Ask the owner for an invite.",
              });
            }
            return { data: user };
          },
          after: async (user) => {
            await ensureWorkspaceForUser(db, { id: user.id, name: user.name }, deployment);
          },
        },
      },
    },
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
