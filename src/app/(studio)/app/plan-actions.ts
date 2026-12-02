"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { publicUrl } from "@/lib/public-url";
import { requireStudioContext } from "@/lib/session";
import { getAccess } from "@/lib/subscription/access";
import { accessConfig, subscriptionProvider } from "@/lib/subscription/config";
import type { CloudPlan, Interval } from "@/lib/subscription/provider";

// These stay open to a read-only studio: subscribing is how it becomes writable.
// Only owners manage the plan.

async function owner() {
  const context = await requireStudioContext();
  if (context.role !== "owner") redirect("/app/billing?error=owner");
  const provider = subscriptionProvider();
  if (!provider) redirect("/app/billing");
  return { ...context, provider };
}

const PLANS: CloudPlan[] = ["cloud_solo", "cloud_studio"];
const INTERVALS: Interval[] = ["month", "year"];

export async function startCheckoutAction(formData: FormData) {
  const { user, workspace, provider } = await owner();
  const plan = formData.get("plan");
  const interval = formData.get("interval");
  if (!PLANS.includes(plan as CloudPlan) || !INTERVALS.includes(interval as Interval)) {
    redirect("/app/billing");
  }
  // One subscription per studio: a subscriber changes plan in the provider's portal.
  const access = await getAccess(getDb(), accessConfig(), workspace.id);
  if (access.state === "subscribed") redirect("/app/billing");
  let url: string;
  try {
    url = await provider.createCheckout({
      plan: plan as CloudPlan,
      interval: interval as Interval,
      workspaceId: workspace.id,
      email: user.email,
      successUrl: publicUrl("/app/billing?checkout=done"),
      returnUrl: publicUrl("/app/billing"),
    });
  } catch (error) {
    console.error(
      "[subscription] checkout failed:",
      error instanceof Error ? error.message : error,
    );
    redirect("/app/billing?error=provider");
  }
  redirect(url);
}

export async function openPortalAction() {
  const { workspace, provider } = await owner();
  let url: string;
  try {
    url = await provider.createPortal({
      workspaceId: workspace.id,
      returnUrl: publicUrl("/app/billing"),
    });
  } catch (error) {
    console.error("[subscription] portal failed:", error instanceof Error ? error.message : error);
    redirect("/app/billing?error=provider");
  }
  redirect(url);
}
