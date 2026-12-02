import type { Metadata } from "next";
import { createClientAction } from "../../actions";
import { ClientFields } from "@/components/studio/client-fields";
import { ActionForm, SubmitButton } from "@/components/studio/form";
import { PageHeader, Panel } from "@/components/studio/page-header";

export const metadata: Metadata = { title: "New client" };

export default function NewClientPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader
        back={{ href: "/app/clients", label: "Clients" }}
        title="New client"
        description="Add a client without a project. For someone who just got in touch, use New inquiry."
      />
      <Panel className="p-6 sm:p-8">
        <ActionForm action={createClientAction}>
          <ClientFields />
          <div className="mt-8 flex justify-end">
            <SubmitButton>Add client</SubmitButton>
          </div>
        </ActionForm>
      </Panel>
    </div>
  );
}
