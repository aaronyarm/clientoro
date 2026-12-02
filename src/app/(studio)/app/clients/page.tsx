import { Plus, Search, Upload } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoadingText } from "@/components/studio/loading-text";
import { EmptyState, PageHeader, Panel } from "@/components/studio/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getDb } from "@/db/client";
import { listClients } from "@/lib/crm/clients";
import { initials } from "@/lib/format";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Clients" };

export default function ClientsPage({ searchParams }: PageProps<"/app/clients">) {
  return (
    <>
      <PageHeader
        title="Clients"
        actions={
          <>
            <Button asChild size="lg" variant="ghost">
              <Link href="/app/import">
                <Upload data-icon="inline-start" strokeWidth={1.6} />
                Import
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/app/clients/new">
                <Plus data-icon="inline-start" />
                New client
              </Link>
            </Button>
          </>
        }
      />
      <Suspense fallback={<LoadingText />}>
        <ClientList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ClientList({
  searchParams,
}: {
  searchParams: PageProps<"/app/clients">["searchParams"];
}) {
  const { workspace } = await requireStudioContext();
  const raw = (await searchParams).q;
  const query = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 100) ?? "";
  const clients = await listClients(getDb(), workspace.id, { query });

  return (
    <>
      <form role="search" action="/app/clients" className="mb-5 max-w-md">
        <label htmlFor="q" className="sr-only">
          Search clients
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="q"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Search by name or email"
            className="pl-9"
          />
        </div>
      </form>

      {clients.length === 0 ? (
        query ? (
          <EmptyState
            title={`No clients match “${query}”`}
            body="Check the spelling, or search by email instead."
            action={
              <Button asChild variant="outline">
                <Link href="/app/clients">Clear search</Link>
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="No clients yet"
            body="Clients appear here when you add an inquiry or a client, or import them from another tool."
            action={
              <Button asChild size="lg">
                <Link href="/app/inquiries/new">
                  <Plus data-icon="inline-start" />
                  Add an inquiry
                </Link>
              </Button>
            }
          />
        )
      ) : (
        <Panel className="overflow-hidden">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Clients</caption>
            <thead className="border-b border-border text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  Name
                </th>
                <th scope="col" className="hidden px-5 py-3 font-medium md:table-cell">
                  Phone
                </th>
                <th scope="col" className="px-5 py-3 text-right font-medium">
                  Projects
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {clients.map((c) => (
                <tr key={c.id} className="group relative hover:bg-muted/50">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className="grid size-9 shrink-0 place-items-center bg-peach text-xs font-medium text-indigo"
                      >
                        {initials(c.name)}
                      </span>
                      <div className="min-w-0">
                        <Link
                          href={`/app/clients/${c.id}`}
                          className="block truncate font-medium after:absolute after:inset-0 group-hover:text-primary"
                        >
                          {c.name}
                        </Link>
                        <span className="block truncate text-muted-foreground">
                          {c.email ?? "No email"}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-5 py-3 text-muted-foreground md:table-cell">
                    {c.phone ?? ""}
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">
                    {c.projectCount > 0 ? (
                      c.projectCount
                    ) : (
                      <span className="text-muted-foreground">0</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
}
