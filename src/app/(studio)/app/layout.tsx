import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { MobileNav, SidebarNav, SidebarNavFallback } from "@/components/studio/studio-nav";
import { UserMenu } from "@/components/studio/user-menu";
import { Button } from "@/components/ui/button";
import { requireStudioContext } from "@/lib/session";

export default function StudioLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[15.5rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-sidebar-border bg-sidebar px-3 py-5 lg:flex">
        <div className="px-2">
          <Logo href="/app" />
        </div>
        <Button asChild size="lg" className="mx-1">
          <Link href="/app/inquiries/new">
            <Plus data-icon="inline-start" />
            New inquiry
          </Link>
        </Button>
        <Suspense fallback={<SidebarNavFallback />}>
          <SidebarNav />
        </Suspense>
        <div className="mt-auto">
          <Suspense fallback={<div className="h-12" />}>
            <SidebarUser />
          </Suspense>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-sidebar-border bg-sidebar/90 px-3 py-2 backdrop-blur lg:hidden">
        <div className="flex items-center gap-1">
          <Suspense fallback={<div className="size-9" />}>
            <MobileNav />
          </Suspense>
          <Logo href="/app" />
        </div>
        <Button asChild size="icon" aria-label="New inquiry">
          <Link href="/app/inquiries/new">
            <Plus />
          </Link>
        </Button>
      </header>

      <main className="w-full max-w-[76rem] flex-1 px-4 pt-8 pb-16 sm:px-8 lg:px-14 lg:pt-12">
        {children}
      </main>
    </div>
  );
}

async function SidebarUser() {
  const { user, workspace } = await requireStudioContext();
  return <UserMenu name={user.name} email={user.email} workspace={workspace.name} />;
}
