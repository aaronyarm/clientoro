"use client";

import {
  CalendarDays,
  ClipboardList,
  Columns3,
  House,
  Menu,
  Package,
  Settings,
  ReceiptText,
  Users,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/logo";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const links = [
  { href: "/app", label: "Today", icon: House, exact: true },
  { href: "/app/projects", label: "Pipeline", icon: Columns3 },
  { href: "/app/clients", label: "Clients", icon: Users },
  { href: "/app/scheduling", label: "Bookings", icon: CalendarDays },
  { href: "/app/invoices", label: "Invoices", icon: ReceiptText },
  { href: "/app/forms", label: "Forms", icon: ClipboardList },
  { href: "/app/workflows", label: "Workflows", icon: Workflow },
  { href: "/app/packages", label: "Packages", icon: Package },
];

const isActive = (pathname: string | null, href: string, exact?: boolean) =>
  pathname !== null && (exact ? pathname === href : pathname.startsWith(href));

/** Icon-over-label links for the indigo rail. */
function RailLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Studio" className="flex flex-col">
      {links.map(({ href, label, icon: Icon, exact }) => {
        const active = isActive(pathname, href, exact);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex flex-col items-center gap-1 py-3 text-[0.7rem] transition-colors",
              active ? "bg-sidebar-accent text-dawn" : "text-dawn/65 hover:text-dawn",
            )}
          >
            {active && <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-peach" />}
            <Icon className="size-[1.15rem]" strokeWidth={1.6} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function RailNav() {
  return <RailLinks pathname={usePathname()} />;
}

export function RailNavFallback() {
  return <RailLinks pathname={null} />;
}

export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label="Open menu"
        className="grid size-10 place-items-center text-dawn hover:bg-sidebar-accent"
      >
        <Menu className="size-5" strokeWidth={1.6} />
      </SheetTrigger>
      <SheetContent side="left" className="w-72 gap-0 border-0 bg-sidebar p-0 text-dawn">
        <SheetTitle className="px-5 py-5">
          <Logo href="/app" tone="light" />
        </SheetTitle>
        <nav aria-label="Studio" className="flex flex-col border-t border-sidebar-border">
          {links.map(({ href, label, icon: Icon, exact }) => {
            const active = isActive(pathname, href, exact);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 border-b border-sidebar-border px-5 py-4 text-[0.95rem]",
                  active ? "bg-sidebar-accent text-dawn" : "text-dawn/75",
                )}
              >
                <Icon className="size-[1.1rem]" strokeWidth={1.6} />
                {label}
              </Link>
            );
          })}
          <Link
            href="/app/settings"
            onClick={() => setOpen(false)}
            aria-current={isActive(pathname, "/app/settings") ? "page" : undefined}
            className="mt-6 flex items-center gap-3 border-y border-sidebar-border px-5 py-4 text-[0.95rem] text-dawn/75"
          >
            <Settings className="size-[1.1rem]" strokeWidth={1.6} />
            Settings
          </Link>
        </nav>
      </SheetContent>
    </Sheet>
  );
}
