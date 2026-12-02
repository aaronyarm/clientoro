import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { SignOutButton } from "@/components/sign-out-button";
import { requireStudioContext } from "@/lib/session";

export const metadata: Metadata = { title: "Studio" };

export default function StudioHomePage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Logo href="/app" />
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
        <Suspense fallback={<p className="text-muted">Loading your studio…</p>}>
          <StudioHome />
        </Suspense>
      </main>
    </div>
  );
}

const upcoming = [
  { title: "Clients and projects", body: "Track every inquiry from first message to delivery." },
  {
    title: "Proposals and contracts",
    body: "Send packages, collect e-signatures, keep a signed PDF.",
  },
  { title: "Invoices and deposits", body: "Get paid through your own Stripe account." },
];

async function StudioHome() {
  const { user, workspace } = await requireStudioContext();
  return (
    <>
      <p className="text-sm text-muted">{workspace.name}</p>
      <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight">
        Welcome, {user.name.split(" ")[0]}.
      </h1>
      <p className="mt-3 max-w-xl text-muted">
        Your studio is set up. There is nothing here yet: clients, projects and proposals will show
        up on this page as you add them.
      </p>
      <ul className="mt-10 grid gap-4 sm:grid-cols-3">
        {upcoming.map((item) => (
          <li key={item.title} className="rounded-xl border border-dashed border-line bg-white p-5">
            <h2 className="font-medium">{item.title}</h2>
            <p className="mt-1 text-sm text-muted">{item.body}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
