import { getDb } from "@/db/client";
import { DEMO_EMAIL, seedDemo } from "@/lib/demo/seed";
import { getDeployment } from "@/lib/deployment";
import { buildSignedContractPdf } from "@/lib/pdf/signed-contract";
import { publicUrl } from "@/lib/public-url";
import { getStorage } from "@/lib/storage/server";

/**
 * `pnpm db:seed` (dev) or `docker compose run --rm web seed` (image, bundled
 * into dist/seed.mjs). Creates the demo studio on a throwaway instance. The
 * password comes from DEMO_PASSWORD and is never printed.
 */
async function main() {
  const result = await seedDemo(getDb(), {
    storage: getStorage(),
    buildPdf: buildSignedContractPdf,
    password: process.env.DEMO_PASSWORD,
    deployment: getDeployment(),
    url: publicUrl,
  });
  if (result.status === "refused") {
    console.error(`Demo not loaded: ${result.reason}`);
    process.exit(1);
  }
  if (result.status === "exists") {
    console.log("The demo studio already exists. Nothing changed.");
  } else {
    console.log(`Demo studio created. Sign in as ${DEMO_EMAIL} with the DEMO_PASSWORD from .env.`);
  }
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error("Demo seed failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
