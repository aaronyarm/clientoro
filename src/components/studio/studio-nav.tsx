"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/app", label: "Overview", exact: true },
  { href: "/app/projects", label: "Pipeline" },
  { href: "/app/clients", label: "Clients" },
];

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Studio" className="-mb-px flex gap-6 overflow-x-auto">
      {links.map((link) => {
        const active =
          pathname !== null &&
          (link.exact ? pathname === link.href : pathname.startsWith(link.href));
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`border-b-2 py-3 text-sm whitespace-nowrap ${
              active
                ? "border-accent font-medium text-ink"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function StudioNav() {
  return <NavLinks pathname={usePathname()} />;
}

/** Shown while the current path is unknown (prerendering a dynamic route). */
export function StudioNavFallback() {
  return <NavLinks pathname={null} />;
}
