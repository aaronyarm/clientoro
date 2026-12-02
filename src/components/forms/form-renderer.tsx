"use client";

import { startTransition, useActionState, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormAnswers } from "@/db/schema";
import { visibleFields, type FormField } from "@/lib/forms/fields";
import { cn } from "@/lib/utils";

export type PublicFormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  done?: boolean;
} | null;

type Action = (state: PublicFormState, formData: FormData) => Promise<PublicFormState>;

/**
 * A lead form or questionnaire as the client sees it. A field with a
 * condition appears only once its source field has the right answer; the
 * server applies the same rule, so hidden answers are never stored.
 */
export function FormRenderer({
  fields,
  action,
  submitLabel,
  pendingLabel = "Sending…",
  done,
}: {
  fields: FormField[];
  action: Action;
  submitLabel: string;
  pendingLabel?: string;
  done: ReactNode;
}) {
  const [values, setValues] = useState<FormAnswers>({});
  const [state, dispatch, pending] = useActionState(action, null);
  if (state?.done) return <>{done}</>;
  const shown = visibleFields(fields, values);
  const errors = state?.fieldErrors ?? {};
  const set = (id: string, value: string | string[]) => setValues((v) => ({ ...v, [id]: value }));

  return (
    <form
      noValidate
      className="space-y-7"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      {/* Left empty by people; bots that fill every field are turned away. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Leave this empty
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {shown.map((field) => (
        <FieldInput
          key={field.id}
          field={field}
          value={values[field.id]}
          error={errors[field.id]}
          onChange={(v) => set(field.id, v)}
        />
      ))}
      {state?.error && (
        <p role="alert" className="border-l-2 border-destructive bg-card px-4 py-3 text-sm">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}

function FieldInput({
  field,
  value,
  error,
  onChange,
}: {
  field: FormField;
  value: string | string[] | undefined;
  error: string | undefined;
  onChange: (value: string | string[]) => void;
}) {
  const id = `f_${field.id}`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [field.help ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ");
  const common = {
    id,
    name: id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy || undefined,
    "aria-required": field.required || undefined,
  };
  const optional = !field.required && (
    <span className="font-normal text-muted-foreground">(optional)</span>
  );
  const footer = (
    <>
      {field.help && (
        <p id={hintId} className="mt-1.5 text-xs text-muted-foreground">
          {field.help}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      )}
    </>
  );

  if (field.type === "select" || field.type === "checkboxes") {
    const multiple = field.type === "checkboxes";
    const selected = Array.isArray(value) ? value : value ? [value] : [];
    return (
      <fieldset aria-describedby={describedBy || undefined}>
        <legend className="mb-3 flex flex-wrap gap-x-2 text-sm font-medium">
          {field.label}
          {optional}
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {field.options.map((option) => {
            const checked = selected.includes(option);
            return (
              <label
                key={option}
                className={cn(
                  "flex cursor-pointer items-center gap-3 border px-3.5 py-3 text-sm transition-colors",
                  checked
                    ? "border-primary bg-card"
                    : "border-border bg-card/60 hover:border-foreground/40",
                )}
              >
                <input
                  type={multiple ? "checkbox" : "radio"}
                  name={id}
                  value={option}
                  checked={checked}
                  className="size-4 accent-[var(--primary)]"
                  onChange={(event) => {
                    if (!multiple) return onChange(option);
                    onChange(
                      event.target.checked
                        ? [...selected, option]
                        : selected.filter((s) => s !== option),
                    );
                  }}
                />
                {option}
              </label>
            );
          })}
        </div>
        {footer}
      </fieldset>
    );
  }

  const text = typeof value === "string" ? value : "";
  return (
    <div>
      <Label htmlFor={id} className="mb-2">
        {field.label}
        {optional}
      </Label>
      {field.type === "textarea" ? (
        <Textarea {...common} rows={5} value={text} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input
          {...common}
          type={
            field.type === "email"
              ? "email"
              : field.type === "phone"
                ? "tel"
                : field.type === "date"
                  ? "date"
                  : field.type === "number"
                    ? "number"
                    : "text"
          }
          autoComplete={
            field.mapTo === "name"
              ? "name"
              : field.type === "email"
                ? "email"
                : field.type === "phone"
                  ? "tel"
                  : undefined
          }
          value={text}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {footer}
    </div>
  );
}
