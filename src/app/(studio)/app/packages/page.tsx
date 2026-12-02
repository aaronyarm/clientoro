import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createPackageAction } from "../document-actions";
import { ActionForm, Field, SubmitButton } from "@/components/studio/form";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, Section } from "@/components/studio/page-header";
import { getDb } from "@/db/client";
import { listPackages } from "@/lib/docs/packages";
import { formatMoney } from "@/lib/money";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Packages" };

export default function PackagesPage() {
  return (
    <>
      <PageHeader
        title="Packages"
        description="What you offer, with a price. Add them to proposals in one click; each proposal keeps its own copy."
      />
      <Suspense fallback={<LoadingText />}>
        <Packages />
      </Suspense>
    </>
  );
}

async function Packages() {
  const { workspace } = await requireStudioContext();
  const packages = await listPackages(getDb(), workspace.id);
  return (
    <div className="grid gap-14 lg:grid-cols-[1fr_22rem]">
      <Section title="Your packages">
        {packages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No packages yet. Add your first one, such as a full-day wedding or a portrait session.
          </p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {packages.map((pkg) => (
              <li key={pkg.id}>
                <Link
                  href={`/app/packages/${pkg.id}/edit`}
                  className="group flex items-baseline gap-6 py-4 transition-colors hover:bg-card"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block group-hover:underline group-hover:underline-offset-4">
                      {pkg.name}
                    </span>
                    {pkg.description && (
                      <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">
                        {pkg.description}
                      </span>
                    )}
                  </span>
                  <span className="type-data pr-2 text-sm">
                    {formatMoney(pkg.priceAmount, pkg.currency)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="New package">
        <ActionForm action={createPackageAction} resetOnSuccess className="space-y-4">
          <Field
            name="name"
            label="Name"
            required
            autoComplete="off"
            placeholder="Full-day wedding"
          />
          <Field
            name="price"
            label={`Price (${workspace.currency})`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="2500.00"
          />
          <Field
            name="description"
            label="Description"
            multiline
            rows={3}
            hint="Shown to the client on the proposal."
          />
          <SubmitButton pendingLabel="Adding…">Add package</SubmitButton>
        </ActionForm>
      </Section>
    </div>
  );
}
