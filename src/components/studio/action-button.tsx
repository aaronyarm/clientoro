"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/crm/form-state";

/** A button that runs one server action and shows its error underneath. */
export function ActionButton({
  action,
  children,
  pendingLabel,
  variant = "outline",
}: {
  action: () => Promise<FormState>;
  children: ReactNode;
  pendingLabel: string;
  variant?: "outline" | "ghost" | "default";
}) {
  const [state, dispatch, pending] = useActionState(async () => action(), null);
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        type="button"
        variant={variant}
        size="sm"
        disabled={pending}
        onClick={() => startTransition(() => dispatch())}
      >
        {pending ? pendingLabel : children}
      </Button>
      {state?.error && (
        <p role="alert" className="max-w-80 text-xs text-destructive">
          {state.error}
        </p>
      )}
    </div>
  );
}
