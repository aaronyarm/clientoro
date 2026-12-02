import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { LogoMark, VerticalWordmark } from "@/components/logo";
import { MobileNav, RailNav, RailNavFallback } from "@/components/studio/studio-nav";
import { UserMenu } from "@/components/studio/user-menu";
import { Button } from "@/components/ui/button";
import { requireStudioContext } from "@/lib/session";

export default function StudioLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[4.5rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col items-stretch bg-sidebar text-sidebar-foreground lg:flex">
        <Link
          href="/app"
          aria-label="Clientoro, Today"
          className="grid h-[4.5rem] place-items-center"
        >
          <LogoMark className="size-8" />
        </Link>
        <Suspense fallback={<RailNavFallback />}>
          <RailNav />
        </Suspense>
        <div className="flex flex-1 items-end justify-center pb-6">
          <VerticalWordmark className="text-dawn/85" />
        </div>
        <div className="grid place-items-center border-t border-sidebar-border py-4">
          <Suspense fallback={<div className="size-10" />}>
            <RailUser />
          </Suspense>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-sidebar px-2 text-dawn lg:hidden">
        <div className="flex items-center gap-2">
          <Suspense fallback={<div className="size-10" />}>
            <MobileNav />
          </Suspense>
          <Link href="/app" className="flex items-center gap-2">
            <LogoMark className="size-6" />
            <span className="font-medium">Clientoro</span>
          </Link>
        </div>
        <Link
          href="/app/inquiries/new"
          aria-label="New inquiry"
          className="grid size-10 place-items-center bg-peach text-indigo"
        >
          <Plus className="size-5" strokeWidth={1.8} />
        </Link>
      </header>

      <div className="flex min-w-0 flex-col">
        <div className="hidden h-[4.5rem] border-b border-border lg:block">
          <div className="flex h-full w-full max-w-[78rem] items-center justify-between px-14">
            <Suspense fallback={<span />}>
              <WorkspaceName />
            </Suspense>
            <Button asChild size="lg">
              <Link href="/app/inquiries/new">
                <Plus data-icon="inline-start" strokeWidth={1.8} />
                New inquiry
              </Link>
            </Button>
          </div>
        </div>
        <main className="w-full max-w-[78rem] flex-1 px-4 pt-8 pb-20 sm:px-8 lg:px-14 lg:pt-14">
          {children}
        </main>
      </div>
    </div>
  );
}

async function RailUser() {
  const { user, workspace } = await requireStudioContext();
  return <UserMenu name={user.name} email={user.email} workspace={workspace.name} />;
}

async function WorkspaceName() {
  const { workspace } = await requireStudioContext();
  return <span className="text-sm text-muted-foreground">{workspace.name}</span>;
}
