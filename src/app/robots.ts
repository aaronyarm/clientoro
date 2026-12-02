import type { MetadataRoute } from "next";

/** Marketing pages are open to search and AI crawlers. Token pages (/p, /f, /b) and the app never are. */
const PRIVATE = ["/app/", "/api/", "/p/", "/f/", "/b/", "/login", "/signup"];
const AI_BOTS = ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Google-Extended"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      ...AI_BOTS.map((userAgent) => ({ userAgent, allow: "/", disallow: PRIVATE })),
      { userAgent: "*", allow: "/", disallow: PRIVATE },
    ],
  };
}
