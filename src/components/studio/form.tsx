"use client";

import {
  createContext,
  startTransition,
  useActionState,
  useContext,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react";
import type { FormState } from "@/lib/crm/form-state";
import { inputClass } from "./styles";

type Action = (state: FormState, formData: FormData) => Promise<FormState>;

const ErrorsContext = createContext<Record<string, string>>({});
const PendingContext = createContext(false);

/**
 * A form bound to a server action, with field errors passed down to each Field.
 * Submits through onSubmit rather than the action prop: React resets a form
 * after an action-prop submit, which would wipe what the user typed when the
 * server returns validation errors. Here the form resets only on success.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, dispatch, pending] = useActionState(async (prev: FormState, data: FormData) => {
    const result = await action(prev, data);
    if (!result && resetOnSuccess) formRef.current?.reset();
    return result;
  }, null);
  return (
    <form
      ref={formRef}
      className={className}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      <PendingContext.Provider value={pending}>
        <ErrorsContext.Provider value={state?.fieldErrors ?? {}}>{children}</ErrorsContext.Provider>
      </PendingContext.Provider>
      {state?.error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
    </form>
  );
}

type FieldProps = {
  name: string;
  label: string;
  hint?: string;
  multiline?: boolean;
  rows?: number;
} & Omit<ComponentProps<"input">, "name">;

export function Field({ name, label, hint, multiline, rows = 4, className, ...props }: FieldProps) {
  const error = useContext(ErrorsContext)[name];
  const describedBy = error ? `${name}-error` : hint ? `${name}-hint` : undefined;
  const common = {
    name,
    id: name,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    className: inputClass,
  };
  return (
    <div className={className}>
      <label htmlFor={name} className="block text-sm font-medium">
        {label}
      </label>
      {multiline ? (
        <textarea
          {...common}
          rows={rows}
          defaultValue={props.defaultValue as string | undefined}
          placeholder={props.placeholder}
          required={props.required}
        />
      ) : (
        <input {...common} {...props} />
      )}
      {error ? (
        <p id={`${name}-error`} className="mt-1 text-xs text-red-700">
          {error}
        </p>
      ) : hint ? (
        <p id={`${name}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({
  children,
  pendingLabel = "Saving…",
  variant = "primary",
  className = "",
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "danger";
  className?: string;
}) {
  const pending = useContext(PendingContext);
  const styles = {
    primary: "bg-ink text-paper hover:bg-ink/85",
    secondary: "border border-line bg-white text-ink hover:bg-paper",
    danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50",
  }[variant];
  return (
    <button
      type="submit"
      disabled={pending}
      className={`rounded-lg px-4 py-2.5 text-sm font-medium disabled:opacity-60 ${styles} ${className}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
