import Link from "next/link";
import type { ReactNode } from "react";
import {
  CHECKED_ON,
  CHECKED_ON_LABEL,
  COMPARED,
  entryPrice,
  money,
  VENDORS,
  type Source,
  type Vendor,
} from "@/lib/marketing/facts";

/** Structured data. `<` is escaped so no string can close the script tag. */
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

/** Page title and the two-sentence answer every cornerstone page opens with. */
export function Lead({ title, answer }: { title: string; answer: [string, string] }) {
  return (
    <header className="pt-12 pb-4 sm:pt-20">
      <h1 className="type-display max-w-4xl text-[2.9rem] sm:text-[4.6rem]">{title}</h1>
      <p data-lead className="mt-8 max-w-2xl text-lg leading-relaxed">
        {answer[0]} {answer[1]}
      </p>
    </header>
  );
}

export function Section({
  title,
  children,
  id,
}: {
  title: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className="mt-16 border-t border-foreground/80 pt-4">
      <h2 className="type-heading text-lg">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-prose space-y-4 leading-relaxed [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5">
      {children}
    </div>
  );
}

export function Checked() {
  return (
    <p className="mt-3 text-sm text-muted-foreground">
      Prices and fees in US dollars, checked on{" "}
      <time dateTime={CHECKED_ON} className="type-data">
        {CHECKED_ON_LABEL}
      </time>
      . Vendors change prices; check their sites before you decide.
    </p>
  );
}

export function Sources({ sources }: { sources: Source[] }) {
  if (sources.length === 0) return null;
  return (
    <p className="mt-2 text-sm text-muted-foreground">
      Sources:{" "}
      {sources.map((s, i) => (
        <span key={s.url}>
          {i > 0 && "; "}
          <a href={s.url} rel="nofollow noopener" className="underline underline-offset-4">
            {s.label}
          </a>
        </span>
      ))}
      .
    </p>
  );
}

function Scroll({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="-mx-6 overflow-x-auto px-6 focus-visible:outline-2"
    >
      {children}
    </div>
  );
}

const th = "border-b border-foreground/80 py-2 pr-6 text-left align-bottom font-medium";
const td = "border-b border-border py-3 pr-6 align-top";

/** One vendor's plans, monthly and yearly. */
export function PlanTable({ vendor }: { vendor: Vendor }) {
  return (
    <div data-price-table>
      <Scroll label={`${vendor.name} plans`}>
        <table className="w-full min-w-[34rem] border-collapse text-sm">
          <caption className="sr-only">
            {vendor.name} plans, checked on {CHECKED_ON_LABEL}
          </caption>
          <thead>
            <tr>
              <th className={th}>Plan</th>
              <th className={th}>Billed monthly</th>
              <th className={th}>Billed yearly</th>
              <th className={th}>What it adds</th>
            </tr>
          </thead>
          <tbody>
            {vendor.plans.map((p) => (
              <tr key={p.name}>
                <td className={`${td} font-medium`}>{p.name}</td>
                <td className={`${td} type-data`}>
                  {p.monthly === 0 ? "Free" : `${money(p.monthly, p.perUser)}/mo`}
                </td>
                <td className={`${td} type-data`}>
                  {p.annualPerMonth === 0
                    ? "Free"
                    : p.annualTotal !== undefined
                      ? `$${p.annualTotal}/yr`
                      : `${money(p.annualPerMonth, p.perUser)}/mo`}
                </td>
                <td className={td}>{p.includes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      <Checked />
      {vendor.notes.length > 0 && (
        <ul className="mt-3 max-w-prose space-y-1 text-sm text-muted-foreground">
          {vendor.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <Sources sources={vendor.sources} />
    </div>
  );
}

/** The five-way comparison. Our row is marked as ours. */
export function ComparisonTable({ keys = COMPARED }: { keys?: Vendor["key"][] }) {
  const vendors = keys.map((k) => VENDORS[k]);
  return (
    <div data-price-table>
      <Scroll label="Comparison of client management tools">
        <table className="w-full min-w-[56rem] border-collapse text-sm">
          <caption className="sr-only">
            Clientoro compared with other tools, prices checked on {CHECKED_ON_LABEL}
          </caption>
          <thead>
            <tr>
              <th className={th}>Tool</th>
              <th className={th}>Self-host</th>
              <th className={th}>Entry price</th>
              <th className={th}>Automations and scheduler from</th>
              <th className={th}>E-sign</th>
              <th className={th}>Payments</th>
              <th className={th}>Importer</th>
              <th className={th}>Licence</th>
            </tr>
          </thead>
          <tbody>
            {vendors.map((v) => (
              <tr key={v.key} className={v.ours ? "bg-peach/45" : undefined}>
                <th scope="row" className={`${td} text-left font-medium`}>
                  {v.name}
                  {v.ours && <span className="block text-xs font-normal">Ours</span>}
                </th>
                <td className={td}>{v.selfHost}</td>
                <td className={td}>{entryPrice(v)}</td>
                <td className={td}>{v.automationsFrom}</td>
                <td className={td}>{v.eSign}</td>
                <td className={td}>{v.payments}</td>
                <td className={td}>{v.importer}</td>
                <td className={td}>{v.licence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      <Checked />
      <p className="mt-2 max-w-prose text-sm text-muted-foreground">
        Clientoro&apos;s cloud prices are proposed; the cloud is not open yet. &ldquo;Not
        checked&rdquo; means the vendor&apos;s pricing or help pages we read don&apos;t say; the
        other cells say only what those pages state.
      </p>
      <Sources sources={vendors.flatMap((v) => v.sources)} />
    </div>
  );
}

export type Verdict = { who: string; pick: string; why: string };

/** Who should pick what. Plain, and honest about when the other tool wins. */
export function Verdicts({ items }: { items: Verdict[] }) {
  return (
    <dl data-verdicts className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
      {items.map((v) => (
        <div key={v.who} className="border-l-2 border-peach pl-4">
          <dt className="font-medium">{v.who}</dt>
          <dd className="mt-1">
            <span className="type-heading">{v.pick}.</span> {v.why}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export type Faq = { q: string; a: string };

export function FaqList({ items }: { items: Faq[] }) {
  return (
    <dl data-faq className="max-w-prose divide-y divide-border">
      {items.map((f) => (
        <div key={f.q} className="py-4 first:pt-0">
          <dt className="font-medium">{f.q}</dt>
          <dd className="mt-2 leading-relaxed text-muted-foreground">{f.a}</dd>
        </div>
      ))}
    </dl>
  );
}

export function faqSchema(items: Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

export function NextSteps() {
  return (
    <div className="mt-16 flex flex-wrap items-baseline gap-x-8 gap-y-3 border-t border-foreground/80 pt-6">
      <Link href="/self-hosted" className="type-heading text-lg underline underline-offset-4">
        Self-host Clientoro free
      </Link>
      <Link href="/pricing" className="underline underline-offset-4">
        See pricing
      </Link>
      <Link href="/open-source" className="underline underline-offset-4">
        Read about the licence
      </Link>
    </div>
  );
}

export type Step = { name: string; text: string };

/** Numbered steps; pair with howToSchema built from the same array. */
export function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol data-steps className="max-w-prose space-y-5">
      {steps.map((s, i) => (
        <li key={s.name} className="grid grid-cols-[2.5rem_1fr]">
          <span className="type-data text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
          <div>
            <h3 className="font-medium">{s.name}</h3>
            <p className="mt-1 leading-relaxed text-muted-foreground">{s.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function howToSchema(name: string, steps: Step[]) {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name,
    step: steps.map((s, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      name: s.name,
      text: s.text,
    })),
  };
}
