"use client";

import { useState } from "react";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { Label } from "@/components/ui/label";
import type { WorkflowStep } from "@/db/schema";
import type { FormState } from "@/lib/crm/form-state";
import { MERGE_FIELD_HELP, STEP_LABELS, STEP_TYPES, type StepType } from "@/lib/workflows/steps";

type Option = { id: string; name: string };

const selectClass = "h-10 w-full border border-input bg-card px-3 text-sm";

/** Adds or edits one step. The fields shown depend on the step type. */
export function StepForm({
  action,
  packages,
  questionnaires,
  initial,
  submitLabel,
  idPrefix,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  packages: Option[];
  questionnaires: Option[];
  initial?: WorkflowStep;
  submitLabel: string;
  idPrefix: string;
}) {
  const [type, setType] = useState<StepType>(initial?.type ?? "send_email");
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <ActionForm action={action} resetOnSuccess={!initial} className="space-y-5">
      <div>
        <Label htmlFor={id("type")} className="mb-2">
          Step
        </Label>
        <select
          id={id("type")}
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value as StepType)}
          className={selectClass}
        >
          {STEP_TYPES.map((t) => (
            <option key={t} value={t}>
              {STEP_LABELS[t]}
            </option>
          ))}
        </select>
      </div>

      {type === "send_proposal" && (
        <div>
          <Label htmlFor={id("packageId")} className="mb-2">
            Package
          </Label>
          {packages.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Add a package first; the proposal is made from it.
            </p>
          ) : (
            <select
              id={id("packageId")}
              name="packageId"
              defaultValue={initial?.type === "send_proposal" ? (initial.packageId ?? "") : ""}
              className={selectClass}
            >
              <option value="">Choose a package</option>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <p className="mt-1.5 text-xs text-muted-foreground">
            Skipped if the project already has a sent proposal.
          </p>
        </div>
      )}

      {type === "send_questionnaire" && (
        <div>
          <Label htmlFor={id("formId")} className="mb-2">
            Questionnaire
          </Label>
          {questionnaires.length === 0 ? (
            <p className="text-sm text-muted-foreground">Write a questionnaire in Forms first.</p>
          ) : (
            <select
              id={id("formId")}
              name="formId"
              defaultValue={initial?.type === "send_questionnaire" ? (initial.formId ?? "") : ""}
              className={selectClass}
            >
              <option value="">Choose a questionnaire</option>
              {questionnaires.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {type === "wait" && (
        <Field
          name="days"
          id={id("days")}
          label="Days"
          type="number"
          min={1}
          max={90}
          defaultValue={initial?.type === "wait" ? String(initial.days) : "3"}
          className="max-w-32"
        />
      )}

      {type === "send_email" && (
        <>
          <Field
            name="subject"
            id={id("subject")}
            label="Subject"
            defaultValue={initial?.type === "send_email" ? initial.subject : ""}
            placeholder="Thanks for getting in touch, {{first_name}}"
          />
          <Field
            name="body"
            id={id("body")}
            label="Message"
            multiline
            rows={6}
            defaultValue={initial?.type === "send_email" ? initial.body : ""}
            hint={`You can use ${MERGE_FIELD_HELP}.`}
          />
        </>
      )}

      {type === "send_contract" && (
        <p className="text-sm text-muted-foreground">
          Sends a contract from your default text, filled from the accepted proposal. Skipped if one
          was already sent.
        </p>
      )}
      {type === "send_invoice" && (
        <p className="text-sm text-muted-foreground">
          Sends an invoice made from the accepted proposal, with your deposit settings. Skipped if
          one was already sent.
        </p>
      )}
      {type === "send_reminder" && (
        <p className="text-sm text-muted-foreground">
          Reminds the client about what&apos;s still waiting: an unpaid invoice, an unsigned
          contract, a proposal or a questionnaire. Invoice reminders follow the usual rules (at most
          five, three days apart).
        </p>
      )}

      <SubmitButton size="default" variant={initial ? "outline" : "default"}>
        {submitLabel}
      </SubmitButton>
    </ActionForm>
  );
}
