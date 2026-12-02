import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/crm/form-state";
import {
  conditionSources,
  FIELD_TYPE_LABELS,
  FIELD_TYPES,
  LOCKED_TARGETS,
  type FormField,
} from "@/lib/forms/fields";

const selectClass = "h-10 w-full border border-input bg-card px-3 text-sm";

/** The form for adding a question or editing one. Server-rendered; the action does the checks. */
export function FieldEditor({
  action,
  fields,
  field,
  submitLabel,
  prefix,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  /** All the form's fields, for "show only when". */
  fields: FormField[];
  field?: FormField;
  submitLabel: string;
  /** Keeps element ids unique when several editors are on the page. */
  prefix: string;
}) {
  const locked = Boolean(field?.mapTo && LOCKED_TARGETS.includes(field.mapTo));
  const sources = conditionSources(fields, field?.id ?? "").filter((s) => s.id !== field?.id);
  const current = field?.showIf ? `${field.showIf.fieldId}::${field.showIf.equals}` : "";
  const id = (name: string) => `${prefix}-${name}`;

  return (
    <ActionForm action={action} className="space-y-5" resetOnSuccess={!field}>
      <Field
        name="label"
        id={id("label")}
        label="Question"
        defaultValue={field?.label}
        placeholder="What's the date of your event?"
        required
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <Label htmlFor={id("type")} className="mb-2">
            Answer type
          </Label>
          {locked ? (
            <>
              <input type="hidden" name="type" value={field!.type} />
              <p id={id("type")} className="flex h-10 items-center text-sm text-muted-foreground">
                {FIELD_TYPE_LABELS[field!.type]}, always required
              </p>
            </>
          ) : (
            <select
              id={id("type")}
              name="type"
              defaultValue={field?.type ?? "text"}
              className={selectClass}
            >
              {FIELD_TYPES.map((t) => (
                <option key={t} value={t}>
                  {FIELD_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          )}
        </div>
        {!locked && (
          <div>
            <Label htmlFor={id("showIf")} className="mb-2">
              Show
            </Label>
            <select id={id("showIf")} name="showIf" defaultValue={current} className={selectClass}>
              <option value="">Always</option>
              {sources.map((s) => (
                <optgroup key={s.id} label={`Only when “${s.label}” is`}>
                  {s.options.map((o) => (
                    <option key={o} value={`${s.id}::${o}`}>
                      {o}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        )}
      </div>
      <Field
        name="options"
        id={id("options")}
        label="Choices"
        multiline
        rows={3}
        defaultValue={field?.options.join("\n")}
        hint="For “Choose one” and “Choose several”: one choice per line."
      />
      <Field
        name="help"
        id={id("help")}
        label="Hint (optional)"
        defaultValue={field?.help ?? ""}
        placeholder="Shown under the question"
      />
      {!locked && (
        <label className="flex items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            name="required"
            defaultChecked={field?.required ?? false}
            className="size-4 accent-[var(--primary)]"
          />
          Required
        </label>
      )}
      <SubmitButton size="default">{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
