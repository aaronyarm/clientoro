import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { inputClass } from "@/components/studio/styles";
import { LoadingText } from "@/components/studio/loading-text";
import { PageHeader, primaryLinkClass } from "@/components/studio/page-header";
import { getDb } from "@/db/client";
import { listClients } from "@/lib/crm/clients";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Clients" };

export default function ClientsPage({ searchParams }: PageProps<"/app/clients">) {
  return (
    <>
      <PageHeader
        title="Clients"
        actions={
          <Link href="/app/clients/new" className={primaryLinkClass}>
            New client
          </Link>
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
      <form role="search" action="/app/clients" className="mb-6 flex max-w-xl gap-2">
        <label htmlFor="q" className="sr-only">
          Search clients
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Search by name or email"
          className={`${inputClass} mt-0`}
        />
        <button
          type="submit"
          className="rounded-lg border border-line bg-white px-4 text-sm font-medium hover:bg-paper"
        >
          Search
        </button>
      </form>

      {clients.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
          {query ? (
            <>
              <p className="font-medium">No clients match “{query}”.</p>
              <p className="mt-1 text-sm text-muted">
                Check the spelling or{" "}
                <Link href="/app/clients" className="underline underline-offset-4">
                  clear the search
                </Link>
                .
              </p>
            </>
          ) : (
            <>
              <p className="font-medium">No clients yet.</p>
              <p className="mt-1 text-sm text-muted">
                Clients appear here when you add an inquiry or a client.
              </p>
              <Link href="/app/inquiries/new" className={`${primaryLinkClass} mt-5`}>
                Add an inquiry
              </Link>
            </>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-paper/60 text-xs tracking-wide text-muted uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  Name
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">
                  Email
                </th>
                <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">
                  Phone
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Projects
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {clients.map((c) => (
                <tr key={c.id} className="hover:bg-paper/60">
                  <td className="px-4 py-3">
                    <Link href={`/app/clients/${c.id}`} className="font-medium hover:underline">
                      {c.name}
                    </Link>
                    {c.email && <span className="block text-muted sm:hidden">{c.email}</span>}
                  </td>
                  <td className="hidden px-4 py-3 text-muted sm:table-cell">{c.email ?? "—"}</td>
                  <td className="hidden px-4 py-3 text-muted md:table-cell">{c.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{c.projectCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
