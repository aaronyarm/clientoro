"use server";

import { getDb } from "@/db/client";
import { DEMO_EMAIL, seedDemo } from "@/lib/demo/seed";
import { getDeployment } from "@/lib/deployment";
import { buildSignedContractPdf } from "@/lib/pdf/signed-contract";
import { publicUrl } from "@/lib/public-url";
import { getStorage } from "@/lib/storage/server";

export type DemoState = { message: string } | null;

/**
 * Development only. The check is here, not just around the button, so a
 * posted action id does nothing on a production build.
 */
export async function loadDemoAction(_: DemoState): Promise<DemoState> {
  if (process.env.NODE_ENV !== "development") return { message: "Demo data is for development." };
  const result = await seedDemo(getDb(), {
    storage: getStorage(),
    buildPdf: buildSignedContractPdf,
    password: process.env.DEMO_PASSWORD,
    deployment: getDeployment(),
    url: publicUrl,
  });
  if (result.status === "refused") return { message: result.reason };
  return {
    message:
      result.status === "exists"
        ? `The demo is already loaded. Sign in as ${DEMO_EMAIL}.`
        : `Demo loaded. Sign in as ${DEMO_EMAIL} with DEMO_PASSWORD from .env.`,
  };
}
