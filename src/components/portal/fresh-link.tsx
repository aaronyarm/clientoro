"use client";

import { startTransition, useActionState } from "react";
import type { FreshLinkState } from "@/app/(portal)/p/portal-actions";
import { Button } from "@/components/ui/button";

/** On an expired portal link: email a new one to the address the studio has. */
export function FreshLinkButton({ action }: { action: () => Promise<FreshLinkState> }) {
  const [state, dispatch, pending] = useActionState(async () => action(), null);
  if (state?.done) {
    return (
      <p role="status" className="mt-8 border-l-2 border-stage-delivered pl-4 leading-relaxed">
        A new link is on its way to the email the studio has for you. It can take a minute or two.
      </p>
    );
  }
  return (
    <div className="mt-8">
      <Button size="lg" disabled={pending} onClick={() => startTransition(() => dispatch())}>
        {pending ? "Sending…" : "Email me a new link"}
      </Button>
      {state?.error && (
        <p role="alert" className="mt-4 border-l-2 border-destructive pl-4 text-sm">
          {state.error}
        </p>
      )}
    </div>
  );
}
