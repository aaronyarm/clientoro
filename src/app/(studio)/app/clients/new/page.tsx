import type { Metadata } from "next";
import { createClientAction } from "../../actions";
import { ClientFields } from "@/components/studio/client-fields";
import { ActionForm, SubmitButton } from "@/components/studio/form";
import { PageHeader } from "@/components/studio/page-header";

export const metadata: Metadata = { title: "New client" };

export default function NewClientPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader
        back={{ href: "/app/clients", label: "Clients" }}
        title="New client"
        description="Add a client without a project. To log someone who just got in touch, use New inquiry."
      />
      <ActionForm
        action={createClientAction}
        className="rounded-2xl border border-line bg-white p-6"
      >
        <ClientFields />
        <div className="mt-6 flex justify-end">
          <SubmitButton>Add client</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
