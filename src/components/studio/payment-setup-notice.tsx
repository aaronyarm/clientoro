import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Setup = {
  configured: boolean;
  state: "not_connected" | "needs_webhook" | "ready";
};

/** Shown wherever the studio can't take card payments yet. Never an error page. */
export function PaymentSetupNotice({ setup, className }: { setup: Setup; className?: string }) {
  const text = !setup.configured
    ? "Online payments aren't set up on this server yet, so clients can't pay by card. Invoices still work: clients see the amounts and pay you another way."
    : setup.state === "needs_webhook"
      ? "Finish connecting Stripe: add the webhook so payments mark your invoices paid."
      : "Connect your Stripe account so clients can pay deposits and balances by card. The money goes straight to you.";
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-4 border-l-2 border-peach bg-card px-5 py-4",
        className,
      )}
    >
      <p className="max-w-2xl text-sm leading-relaxed">{text}</p>
      <Link
        href="/app/settings/payments"
        className="inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline"
      >
        {setup.configured
          ? setup.state === "needs_webhook"
            ? "Finish setup"
            : "Connect Stripe"
          : "How to set it up"}
        <ArrowRight className="size-3.5" strokeWidth={1.6} />
      </Link>
    </div>
  );
}
