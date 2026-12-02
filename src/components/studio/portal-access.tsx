"use client";

import { KeyRound } from "lucide-react";
import { startTransition, useActionState } from "react";
import type { PortalLinkState } from "@/app/(studio)/app/portal-actions";
import { Button } from "@/components/ui/button";
import { CopyLink } from "./copy-link";

/** Makes a portal link and shows it once, so the studio can also send it another way. */
export function CreatePortalLink({
  action,
  hasEmail,
}: {
  action: () => Promise<PortalLinkState>;
  hasEmail: boolean;
}) {
  const [state, dispatch, pending] = useActionState(async () => action(), null);
  return (
    <div className="space-y-4">
      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={pending}
        onClick={() => startTransition(() => dispatch())}
      >
        <KeyRound data-icon="inline-start" strokeWidth={1.6} />
        {pending ? "Making a link…" : hasEmail ? "Email a portal link" : "Make a portal link"}
      </Button>
      {state?.error && (
        <p role="alert" className="border-l-2 border-destructive pl-3 text-sm">
          {state.error}
        </p>
      )}
      {state?.link && (
        <div className="space-y-2">
          <CopyLink url={state.link} label="Portal link, shown once" />
          <p className="text-xs text-muted-foreground">
            {state.emailed
              ? "Emailed to the client. You can also copy it into a message."
              : "Copy it into a message to the client; it isn't stored, so it can't be shown again."}
          </p>
        </div>
      )}
    </div>
  );
}
