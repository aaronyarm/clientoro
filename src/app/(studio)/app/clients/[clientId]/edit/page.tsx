import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { updateClientAction } from "../../../actions";
import { ClientFields } from "@/components/studio/client-fields";
import { ActionForm, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader } from "@/components/studio/page-header";
import { getDb } from "@/db/client";
import { getClient } from "@/lib/crm/clients";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Edit client" };

export default function EditClientPage({ params }: PageProps<"/app/clients/[clientId]/edit">) {
  return (
    <div className="max-w-2xl">
      <Suspense fallback={<LoadingText />}>
        <EditClient params={params} />
      </Suspense>
    </div>
  );
}

async function EditClient({
  params,
}: {
  params: PageProps<"/app/clients/[clientId]/edit">["params"];
}) {
  const { workspace } = await requireStudioContext();
  const { clientId } = await params;
  const client = await getClient(getDb(), workspace.id, clientId);
  if (!client) notFound();
  return (
    <>
      <PageHeader
        back={{ href: `/app/clients/${client.id}`, label: client.name }}
        title="Edit client"
      />
      <ActionForm
        action={updateClientAction.bind(null, client.id)}
        className="rounded-2xl border border-line bg-white p-6"
      >
        <ClientFields client={client} />
        <div className="mt-6 flex justify-end">
          <SubmitButton>Save changes</SubmitButton>
        </div>
      </ActionForm>
    </>
  );
}
