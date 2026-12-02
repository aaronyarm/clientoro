import { Trash2 } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { deletePackageAction, updatePackageAction } from "../../../document-actions";
import { ConfirmAction } from "@/components/studio/confirm-action";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { getPackage } from "@/lib/docs/packages";
import { toMoneyInput } from "@/lib/money";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Edit package" };

export default function EditPackagePage({ params }: PageProps<"/app/packages/[packageId]/edit">) {
  return (
    <Suspense fallback={<LoadingText />}>
      <EditPackage params={params} />
    </Suspense>
  );
}

async function EditPackage({
  params,
}: {
  params: PageProps<"/app/packages/[packageId]/edit">["params"];
}) {
  const { workspace } = await requireStudioContext();
  const { packageId } = await params;
  const pkg = await getPackage(getDb(), workspace.id, packageId);
  if (!pkg) notFound();
  return (
    <>
      <PageHeader
        back={{ href: "/app/packages", label: "Packages" }}
        title={pkg.name}
        actions={
          <ConfirmAction
            trigger={
              <Button variant="ghost" className="text-muted-foreground hover:text-destructive">
                <Trash2 data-icon="inline-start" />
                Delete
              </Button>
            }
            title={`Delete ${pkg.name}?`}
            description="Proposals that already include it keep their copy of the line."
            confirmLabel="Delete package"
            pendingLabel="Deleting…"
            cancelLabel="Keep package"
            destructive
            action={deletePackageAction.bind(null, pkg.id)}
          />
        }
      />
      <ActionForm action={updatePackageAction.bind(null, pkg.id)} className="max-w-xl space-y-4">
        <Field name="name" label="Name" required autoComplete="off" defaultValue={pkg.name} />
        <Field
          name="price"
          label={`Price (${pkg.currency})`}
          inputMode="decimal"
          autoComplete="off"
          defaultValue={toMoneyInput(pkg.priceAmount, pkg.currency)}
        />
        <Field
          name="description"
          label="Description"
          multiline
          rows={4}
          defaultValue={pkg.description ?? ""}
        />
        <SubmitButton>Save package</SubmitButton>
      </ActionForm>
    </>
  );
}
