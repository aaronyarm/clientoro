import type { Metadata } from "next";
import { createInquiryAction } from "../../actions";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { PageHeader } from "@/components/studio/page-header";

export const metadata: Metadata = { title: "New inquiry" };

export default function NewInquiryPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader
        back={{ href: "/app", label: "Overview" }}
        title="New inquiry"
        description="Someone got in touch. Add them here and they land in your pipeline as an inquiry."
      />
      <ActionForm action={createInquiryAction} className="space-y-8">
        <fieldset className="grid gap-5 rounded-2xl border border-line bg-white p-6 sm:grid-cols-2">
          <legend className="px-1 text-sm font-medium text-muted">Who</legend>
          <Field
            name="clientName"
            label="Name"
            required
            className="sm:col-span-2"
            autoComplete="off"
          />
          <Field name="email" label="Email" type="email" autoComplete="off" />
          <Field name="phone" label="Phone" type="tel" autoComplete="off" />
        </fieldset>
        <fieldset className="grid gap-5 rounded-2xl border border-line bg-white p-6 sm:grid-cols-2">
          <legend className="px-1 text-sm font-medium text-muted">What</legend>
          <Field
            name="title"
            label="Project"
            required
            className="sm:col-span-2"
            placeholder="e.g. Autumn wedding at the boathouse"
            autoComplete="off"
          />
          <Field
            name="eventDate"
            label="Event date"
            type="date"
            hint="Leave empty if not set yet."
          />
          <Field
            name="message"
            label="Their message"
            multiline
            rows={4}
            className="sm:col-span-2"
            hint="Saved as the first note on the project."
          />
        </fieldset>
        <div className="flex justify-end">
          <SubmitButton pendingLabel="Adding…">Add inquiry</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
