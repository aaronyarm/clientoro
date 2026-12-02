"use client";

import { Columns3, House, Menu, Plus, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const links = [
  { href: "/app", label: "Today", icon: House, exact: true },
  { href: "/app/projects", label: "Pipeline", icon: Columns3 },
  { href: "/app/clients", label: "Clients", icon: Users },
];

function NavLinks({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <nav aria-label="Studio" className="flex flex-col gap-0.5">
      {links.map(({ href, label, icon: Icon, exact }) => {
        const active = pathname !== null && (exact ? pathname === href : pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex h-9 items-center gap-3 rounded-lg px-2.5 text-[0.9rem] font-medium transition-colors",
              active
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
            )}
          >
            <Icon
              className={cn(
                "size-[1.05rem]",
                active ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
              )}
              strokeWidth={2}
            />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function SidebarNav() {
  return <NavLinks pathname={usePathname()} />;
}

/** Rendered while the path is unknown (prerendering a dynamic route). */
export function SidebarNavFallback() {
  return <NavLinks pathname={null} />;
}

export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Open menu">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 gap-6 p-4">
        <SheetTitle className="flex items-center gap-2.5">
          <LogoMark />
          <span className="type-heading text-[1.15rem]">Clientoro</span>
        </SheetTitle>
        <Button asChild size="lg" className="w-full">
          <Link href="/app/inquiries/new" onClick={() => setOpen(false)}>
            <Plus data-icon="inline-start" />
            New inquiry
          </Link>
        </Button>
        <NavLinks pathname={pathname} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
