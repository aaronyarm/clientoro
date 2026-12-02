import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { getDeployment } from "@/lib/deployment";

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

/** Cloud sign-ups are a preview: say so before anyone expects a bill or a contract. */
async function CloudNotice() {
  await connection();
  if (getDeployment() !== "cloud") return null;
  return (
    <p
      data-cloud-notice
      className="mt-6 border-l-2 border-peach pl-3 text-xs leading-relaxed text-muted-foreground"
    >
      Clientoro cloud is in preview. Nothing is charged: your studio starts on the Solo plan, and
      its prices are proposed, pending approval.
    </p>
  );
}
