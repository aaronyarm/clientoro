"use client";

import { startTransition, useActionState } from "react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/crm/form-state";
import { cn } from "@/lib/utils";

/** On/off for a workflow, with the reason when it can't be turned on yet. */
export function EnabledToggle({
  enabled,
  action,
  name,
}: {
  enabled: boolean;
  action: () => Promise<FormState>;
  name: string;
}) {
  const [state, dispatch, pending] = useActionState(async () => action(), null);
  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-2 text-xs">
          <span
            aria-hidden
            className={cn(
              "inline-block size-2.5",
              enabled ? "bg-stage-delivered" : "bg-background ring-1 ring-indigo/30 ring-inset",
            )}
          />
          {enabled ? "On" : "Off"}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          aria-label={`${enabled ? "Turn off" : "Turn on"} ${name}`}
          onClick={() => startTransition(() => dispatch())}
        >
          {pending ? "Saving…" : enabled ? "Turn off" : "Turn on"}
        </Button>
      </div>
      {state?.error && (
        <p role="alert" className="max-w-64 text-right text-xs text-destructive">
          {state.error}
        </p>
      )}
    </div>
  );
}
