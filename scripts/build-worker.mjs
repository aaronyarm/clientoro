// Bundles the TypeScript worker (src/worker) into dist/worker.mjs and the demo
// seed (src/seed) into dist/seed.mjs. Packages
// stay external and load from node_modules at runtime. "server-only" is a
// Next.js guard; outside Next it would throw, so it is stubbed here.
import { build } from "esbuild";

await build({
  entryPoints: { worker: "src/worker/index.ts", seed: "src/seed/index.ts" },
  outdir: "dist",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  packages: "external",
  jsx: "automatic",
  sourcemap: true,
  logLevel: "warning",
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
  plugins: [
    {
      name: "stub-server-only",
      setup(b) {
        b.onResolve({ filter: /^server-only$/ }, () => ({
          path: "server-only",
          namespace: "stub",
        }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "", loader: "js" }));
      },
    },
  ],
});
console.log("Built dist/worker.mjs and dist/seed.mjs");
