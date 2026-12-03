import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { getDeployment } from "@/lib/deployment";
import { accessConfig } from "@/lib/subscription/config";

export const metadata: Metadata = { title: "Create your studio" };

export default function SignupPage() {
  return (
    <>
      <AuthForm mode="signup" />
      <Suspense fallback={null}>
        <CloudNotice />
      </Suspense>
    </>
  );
}

/** Cloud only: the trial terms once billing is on, otherwise the preview. */
async function CloudNotice() {
  await connection();
  if (getDeployment() !== "cloud") return null;
  const config = accessConfig();
  if (config.billingEnabled) {
    return (
      <p
        data-cloud-notice
        className="mt-6 border-l-2 border-peach pl-3 text-xs leading-relaxed text-muted-foreground"
      >
        {config.trialDays > 0
          ? `Free for ${config.trialDays} days, no card needed. After that, subscribe to keep creating and sending; your clients' links keep working either way.`
          : "Subscribe to start creating and sending."}
      </p>
    );
  }
  return (
    <p
      data-cloud-notice
      className="mt-6 border-l-2 border-peach pl-3 text-xs leading-relaxed text-muted-foreground"
    >
      Clientoro cloud is in preview. Nothing is charged: your studio starts on the Solo plan, and
      nothing is charged while the cloud is in preview.
    </p>
  );
}
