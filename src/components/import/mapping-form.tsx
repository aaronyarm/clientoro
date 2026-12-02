"use client";

import { ActionForm, SubmitButton } from "@/components/studio/form";
import { Label } from "@/components/ui/label";
import type { ImportKind, ImportMapping } from "@/db/schema";
import type { FormState } from "@/lib/crm/form-state";
import { TARGETS } from "@/lib/import/mapping";

const selectClass = "h-10 w-full border border-input bg-card px-3 text-sm";

/** Which column fills what, with the file's first rows shown under each choice. */
export function MappingForm({
  kind,
  headers,
  sample,
  mapping,
  rowCount,
  action,
}: {
  kind: ImportKind;
  headers: string[];
  sample: string[][];
  mapping: ImportMapping;
  rowCount: number;
  action: (state: FormState, formData: FormData) => Promise<FormState>;
}) {
  const example = (i: number) =>
    sample
      .map((r) => r[i])
      .filter(Boolean)
      .slice(0, 2)
      .join(", ");
  return (
    <ActionForm action={action} className="space-y-8">
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        {TARGETS[kind]
          .filter((t) => !t.multi)
          .map((target) => {
            const value = mapping[target.key];
            return (
              <div key={target.key}>
                <Label htmlFor={`map_${target.key}`} className="mb-2">
                  {target.label}
                </Label>
                <select
                  id={`map_${target.key}`}
                  name={`map_${target.key}`}
                  defaultValue={typeof value === "number" ? String(value) : ""}
                  className={selectClass}
                >
                  <option value="">Not in this file</option>
                  {headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h}
                      {example(i) ? ` (e.g. ${example(i).slice(0, 40)})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
      </div>
      {TARGETS[kind]
        .filter((t) => t.multi)
        .map((target) => {
          const picked = new Set(
            Array.isArray(mapping[target.key]) ? (mapping[target.key] as number[]) : [],
          );
          return (
            <fieldset key={target.key}>
              <legend className="mb-3 text-sm font-medium">
                {target.label}{" "}
                <span className="font-normal text-muted-foreground">
                  {target.key === "address"
                    ? "(joined in this order)"
                    : "(each saved as “Column: value”)"}
                </span>
              </legend>
              <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                {headers.map((h, i) => (
                  <label key={i} className="flex min-w-0 items-center gap-2.5 text-sm">
                    <input
                      type="checkbox"
                      name={`map_${target.key}`}
                      value={i}
                      defaultChecked={picked.has(i)}
                      className="size-4 shrink-0 accent-[var(--primary)]"
                    />
                    <span className="truncate">{h}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
      <div className="max-w-sm">
        <Label htmlFor="dateOrder" className="mb-2">
          Dates in this file are written
        </Label>
        <select id="dateOrder" name="dateOrder" defaultValue="mdy" className={selectClass}>
          <option value="mdy">Month first (06/14/2027)</option>
          <option value="dmy">Day first (14/06/2027)</option>
          <option value="ymd">Year first (2027-06-14)</option>
        </select>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Dates that don&apos;t fit are left out and the row is marked for review.
        </p>
      </div>
      <SubmitButton pendingLabel="Importing…">
        Import {rowCount} {rowCount === 1 ? "row" : "rows"}
      </SubmitButton>
    </ActionForm>
  );
}
