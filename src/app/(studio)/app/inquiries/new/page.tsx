import type { Metadata } from "next";
import { createInquiryAction } from "../../actions";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { PageHeader } from "@/components/studio/page-header";

export const metadata: Metadata = { title: "New inquiry" };

function FormGroup({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-x-10 gap-y-4 border-t border-border py-8 md:grid-cols-[13rem_1fr]">
      <div>
        <h2 className="type-heading text-base">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">{children}</div>
    </div>
  );
}

export default function NewInquiryPage() {
  return (
    <div className="max-w-4xl">
      <PageHeader
        back={{ href: "/app", label: "Today" }}
        title="New inquiry"
        description="Someone got in touch. Add them here and they land in your pipeline as an inquiry."
      />
      <ActionForm action={createInquiryAction}>
        <FormGroup title="Who" description="The person or couple who contacted you.">
          <Field
            name="clientName"
            label="Name"
            required
            className="sm:col-span-2"
            autoComplete="off"
          />
          <Field name="email" label="Email" type="email" autoComplete="off" />
          <Field name="phone" label="Phone" type="tel" autoComplete="off" />
        </FormGroup>
        <FormGroup
          title="What"
          description="What they asked about. You can change all of it later."
        >
          <Field
            name="title"
            label="Project"
            required
            className="sm:col-span-2"
            placeholder="Autumn wedding at the boathouse"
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
        </FormGroup>
        <div className="flex justify-end gap-2 border-t border-border pt-6">
          <SubmitButton pendingLabel="Adding…">Add inquiry</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
