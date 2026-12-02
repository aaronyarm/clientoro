"use client";

import { useActionState } from "react";
import { loadDemoAction, type DemoState } from "@/app/(auth)/login/demo-actions";
import { Button } from "@/components/ui/button";

export function LoadDemo() {
  const [state, action, pending] = useActionState<DemoState, FormData>(loadDemoAction, null);
  return (
    <form
      action={action}
      className="mx-auto mt-8 w-full max-w-sm border-t border-border pt-4 text-sm"
    >
      <p className="text-muted-foreground">Development only: load the Northlight Studio demo.</p>
      <Button type="submit" variant="outline" size="sm" className="mt-2" disabled={pending}>
        {pending ? "Loading demo" : "Load demo"}
      </Button>
      {state && (
        <p role="status" className="mt-2">
          {state.message}
        </p>
      )}
    </form>
  );
}
