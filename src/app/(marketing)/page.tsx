import Link from "next/link";
import { Logo } from "@/components/logo";
import { PipelinePreview } from "@/components/pipeline-preview";
import { Button } from "@/components/ui/button";
import { SITE } from "@/lib/site";

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col overflow-x-clip">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2 text-sm">
          <Button asChild variant="ghost">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild>
            <Link href="/signup">Create your studio</Link>
          </Button>
        </nav>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-16 px-6 py-16 lg:grid-cols-[1fr_auto] lg:py-24">
        <div className="max-w-xl">
          <h1 className="type-display text-[3.4rem] sm:text-[5rem]">
            From first inquiry to paid deposit.
          </h1>
          <p className="mt-6 text-lg leading-relaxed text-muted-foreground">{SITE.oneLiner}</p>
          <div className="mt-9 flex flex-wrap gap-2">
            <Button asChild size="lg">
              <Link href="/signup">Create your studio</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href="https://github.com/clientoro/clientoro">Self-host with Docker</a>
            </Button>
          </div>
          <p className="mt-6 text-sm text-muted-foreground">
            Open source under AGPL-3.0. Every feature in the free self-hosted version.
          </p>
        </div>
        <div className="relative hidden lg:block">
          <div className="absolute -inset-10 -z-10 rounded-[3rem] bg-primary" />
          <div className="rotate-[3deg]">
            <PipelinePreview />
          </div>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-6xl border-t border-border px-6 py-6 text-sm text-muted-foreground">
        Clientoro is not affiliated with HoneyBook or Dubsado. Product names belong to their owners.
      </footer>
    </div>
  );
}
