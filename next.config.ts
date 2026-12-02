import type { NextConfig } from "next";

// These headers apply everywhere. A strict nonce-based Content-Security-Policy
// is still to come; until then, CSP only controls who may frame the app.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// Nothing may be framed except lead forms (/f/<token>), which studios embed
// on their own websites.
const noFraming = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];
const embeddable = [{ key: "Content-Security-Policy", value: "frame-ancestors *" }];

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // Project files can be up to 10 MB (src/lib/portal/files.ts), plus multipart overhead.
    // This raises the limit for every server action, including public forms.
    serverActions: { bodySizeLimit: "11mb" },
    // /app requests pass through src/proxy.ts, which buffers bodies up to this size.
    proxyClientMaxBodySize: "11mb",
  },
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/:path((?!f/).*)", headers: noFraming },
      { source: "/f/:token", headers: embeddable },
    ];
  },
};

export default nextConfig;
