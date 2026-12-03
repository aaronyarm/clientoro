import { getDeployment, type Deployment } from "../deployment";
import { polarProvider, type PolarProducts } from "./polar";
import type { SubscriptionProvider } from "./provider";

export type AccessConfig = {
  deployment: Deployment;
  /** True only in the cloud with every POLAR_* variable set. Until then nothing locks. */
  billingEnabled: boolean;
  trialDays: number;
};

const PRODUCT_ENV: Record<keyof PolarProducts, string> = {
  "cloud_solo:month": "POLAR_PRODUCT_SOLO_MONTHLY",
  "cloud_solo:year": "POLAR_PRODUCT_SOLO_YEARLY",
  "cloud_studio:month": "POLAR_PRODUCT_STUDIO_MONTHLY",
  "cloud_studio:year": "POLAR_PRODUCT_STUDIO_YEARLY",
};

/**
 * The Polar provider from env, or null (self-hosted, or the cloud before Polar
 * is set up). Read when called, never at import time. No server-only: the
 * worker bundle uses accessConfig.
 */
export function subscriptionProvider(
  env: NodeJS.ProcessEnv = process.env,
): SubscriptionProvider | null {
  if (getDeployment(env) !== "cloud") return null;
  const accessToken = env.POLAR_ACCESS_TOKEN;
  const webhookSecret = env.POLAR_WEBHOOK_SECRET;
  const products = Object.fromEntries(
    Object.entries(PRODUCT_ENV).map(([key, name]) => [key, env[name] ?? ""]),
  ) as PolarProducts;
  if (!accessToken || !webhookSecret || Object.values(products).some((p) => !p)) return null;
  const apiUrl =
    env.POLAR_API_URL ||
    (env.POLAR_SERVER === "production" ? "https://api.polar.sh" : "https://sandbox-api.polar.sh");
  return polarProvider({ accessToken, webhookSecret, apiUrl, products });
}

export function accessConfig(env: NodeJS.ProcessEnv = process.env): AccessConfig {
  const days = Number(env.CLOUD_TRIAL_DAYS ?? 7);
  return {
    deployment: getDeployment(env),
    billingEnabled: subscriptionProvider(env) !== null,
    trialDays: Number.isFinite(days) && days >= 0 ? Math.floor(days) : 7,
  };
}
