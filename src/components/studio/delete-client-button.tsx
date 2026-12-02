"use client";

import { useActionState } from "react";
import type { FormState } from "@/lib/crm/form-state";

export function DeleteClientButton({ action }: { action: () => Promise<FormState> }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm("Delete this client and their notes? This can't be undone.")) {
          event.preventDefault();
        }
      }}
    >
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Delete client"}
      </button>
      {state?.error && (
        <p role="alert" className="mt-2 max-w-xs text-sm text-red-700">
          {state.error}
        </p>
      )}
    </form>
  );
}
