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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/crm/form-state";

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
        <p
          role="alert"
          className="mt-4 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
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

export function Field({
  name,
  id = name,
  label,
  hint,
  multiline,
  rows = 4,
  className,
  ...props
}: FieldProps) {
  const error = useContext(ErrorsContext)[name];
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const common = {
    name,
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
  };
  return (
    <div className={className}>
      <Label htmlFor={id} className="mb-2">
        {label}
      </Label>
      {multiline ? (
        <Textarea
          {...common}
          rows={rows}
          defaultValue={props.defaultValue as string | undefined}
          placeholder={props.placeholder}
          required={props.required}
        />
      ) : (
        <Input {...common} {...props} />
      )}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({
  children,
  pendingLabel = "Saving…",
  variant = "default",
  size = "lg",
  className,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
}) {
  const pending = useContext(PendingContext);
  return (
    <Button type="submit" disabled={pending} variant={variant} size={size} className={className}>
      {pending ? pendingLabel : children}
    </Button>
  );
}

/** A file input that shows the action's error for it, like Field. */
export function FileField({
  name,
  id = name,
  label,
  hint,
  accept,
}: {
  name: string;
  id?: string;
  label: string;
  hint?: string;
  accept?: string;
}) {
  const error = useContext(ErrorsContext)[name];
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="min-w-0 flex-1">
      <Label htmlFor={id} className="mb-2">
        {label}
      </Label>
      <input
        type="file"
        id={id}
        name={name}
        accept={accept}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="block w-full border border-input bg-card text-sm text-muted-foreground file:mr-3 file:h-10 file:cursor-pointer file:border-0 file:border-r file:border-input file:bg-background file:px-3 file:text-sm file:font-medium file:text-foreground hover:file:bg-muted aria-invalid:border-destructive"
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
