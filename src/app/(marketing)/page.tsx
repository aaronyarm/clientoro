import Link from "next/link";
import { Logo } from "@/components/logo";
import { SITE } from "@/lib/site";

export default function HomePage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6">
      <header className="flex items-center justify-between py-6">
        <Logo />
        <nav className="flex items-center gap-5 text-sm">
          <Link href="/login" className="text-muted hover:text-ink">
            Sign in
          </Link>
          <Link
            href="/signup"
            className="rounded-full bg-ink px-4 py-2 font-medium text-paper hover:bg-ink/85"
          >
            Get started
          </Link>
        </nav>
      </header>

      <main className="flex flex-1 flex-col justify-center py-20">
        <p className="text-sm font-medium tracking-wide text-accent uppercase">
          Open source · Self-host free
        </p>
        <h1 className="mt-4 max-w-3xl font-display text-5xl leading-tight font-semibold tracking-tight sm:text-6xl">
          From first inquiry to paid deposit, in one place you own.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">{SITE.oneLiner}</p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/signup"
            className="rounded-full bg-accent px-6 py-3 font-medium text-accent-ink hover:bg-accent/90"
          >
            Create your studio
          </Link>
          <a
            href="https://github.com/clientoro/clientoro"
            className="rounded-full border border-line px-6 py-3 font-medium hover:border-ink/40"
          >
            Self-host with Docker
          </a>
        </div>
      </main>

      <footer className="border-t border-line py-6 text-sm text-muted">
        Clientoro is not affiliated with HoneyBook or Dubsado. Product names belong to their owners.
      </footer>
    </div>
  );
}
