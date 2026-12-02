import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  eyebrow,
  description,
  back,
  actions,
}: {
  title: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8">
      {back && (
        <Link href={back.href} className="text-sm text-muted hover:text-ink">
          ← {back.label}
        </Link>
      )}
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="text-sm text-muted">{eyebrow}</p>}
          <h1 className="font-display text-3xl font-semibold tracking-tight break-words sm:text-4xl">
            {title}
          </h1>
          {description && <p className="mt-2 max-w-2xl text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </div>
    </div>
  );
}

export const primaryLinkClass =
  "inline-flex items-center rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-paper hover:bg-ink/85";
export const secondaryLinkClass =
  "inline-flex items-center rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-paper";
