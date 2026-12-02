import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { SignOutButton } from "@/components/sign-out-button";
import { StudioNav, StudioNavFallback } from "@/components/studio/studio-nav";

export default function StudioLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex items-center justify-between gap-4 pt-4 pb-1">
            <Logo href="/app" />
            <div className="flex items-center gap-5">
              <Link
                href="/app/inquiries/new"
                className="rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-accent-ink hover:bg-accent/90"
              >
                New inquiry
              </Link>
              <SignOutButton />
            </div>
          </div>
          <Suspense fallback={<StudioNavFallback />}>
            <StudioNav />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">{children}</main>
    </div>
  );
}
