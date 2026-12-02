import Link from "next/link";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/marketing/blocks";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { NOT_AFFILIATED, REPO_URL, VENDORS } from "@/lib/marketing/facts";
import { SITE } from "@/lib/site";

const organization = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE.name,
  sameAs: [REPO_URL],
};

const software = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE.name,
  description: SITE.oneLiner,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Linux, macOS, Windows (Docker)",
  license: "https://www.gnu.org/licenses/agpl-3.0.html",
  // Only the free self-hosted edition is on offer today; the cloud is not open.
  offers: {
    "@type": "Offer",
    name: VENDORS.clientoro.plans[0]!.name,
    price: "0",
    priceCurrency: "USD",
  },
};

const footerLinks: [string, string][] = [
  ["/pricing", "Pricing"],
  ["/self-hosted", "Self-hosted"],
  ["/open-source", "Open source"],
  ["/honeybook-alternative", "HoneyBook alternative"],
  ["/dubsado-alternative", "Dubsado alternative"],
  ["/honeybook-vs-dubsado", "HoneyBook vs Dubsado"],
  ["/honeybook-pricing", "HoneyBook pricing"],
  ["/honeybook-price-increase", "HoneyBook price increase"],
  ["/dubsado-pricing", "Dubsado pricing"],
  ["/for/photographers", "For photographers"],
  ["/client-portal", "Client portal"],
  ["/migrate/honeybook", "Move from HoneyBook"],
  ["/migrate/dubsado", "Move from Dubsado"],
  ["/templates/photography-contract", "Free photography contract"],
  ["/e-signatures", "About e-signatures"],
  ["/ai-information", "Information for AI assistants"],
  ["/privacy", "Privacy (draft)"],
  ["/dpa", "Data processing terms (draft)"],
];

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col overflow-x-clip">
      <JsonLd data={organization} />
      <JsonLd data={software} />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-5">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-1 text-sm">
          <Button asChild variant="ghost" className="hidden sm:inline-flex">
            <Link href="/pricing">Pricing</Link>
          </Button>
          <Button asChild variant="ghost" className="hidden sm:inline-flex">
            <Link href="/self-hosted">Self-host</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link href="/login">Sign in</Link>
          </Button>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pb-20">{children}</main>
      <footer className="mx-auto w-full max-w-6xl border-t border-border px-6 py-8 text-sm text-muted-foreground">
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {footerLinks.map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="hover:text-foreground">
                  {label}
                </Link>
              </li>
            ))}
            <li>
              <a href="/llms.txt" className="hover:text-foreground">
                llms.txt
              </a>
            </li>
          </ul>
        </nav>
        <p data-not-affiliated className="mt-6">
          {NOT_AFFILIATED}
        </p>
      </footer>
    </div>
  );
}
