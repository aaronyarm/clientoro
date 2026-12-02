import Link from "next/link";
import { ContourSky } from "@/components/contour-sky";
import { Logo } from "@/components/logo";
import { PipelinePreview } from "@/components/pipeline-preview";
import { Button } from "@/components/ui/button";
import { SITE } from "@/lib/site";

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col overflow-x-clip">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-1 text-sm">
          <Button asChild variant="ghost">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild>
            <Link href="/signup">Create your studio</Link>
          </Button>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 pt-14 pb-20 lg:pt-20">
        <h1 className="type-display max-w-4xl text-[3.4rem] sm:text-[6rem]">
          From first inquiry to paid deposit.
        </h1>
        <div className="mt-10 grid gap-10 md:grid-cols-[1fr_auto] md:items-end">
          <p className="max-w-md text-lg leading-relaxed text-muted-foreground">{SITE.oneLiner}</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="lg">
              <Link href="/signup">Create your studio</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href="https://github.com/clientoro/clientoro">Self-host with Docker</a>
            </Button>
          </div>
        </div>

        <div className="relative mt-16 h-[30rem] overflow-hidden">
          <ContourSky id="home" className="absolute inset-0 h-full w-full" bands={11} seed={5} />
          <div className="absolute top-12 left-1/2 hidden -translate-x-1/2 md:block">
            <PipelinePreview />
          </div>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">
          Open source under AGPL-3.0. Every feature in the free self-hosted version.
        </p>
      </main>

      <footer className="mx-auto w-full max-w-6xl border-t border-border px-6 py-6 text-sm text-muted-foreground">
        Clientoro is not affiliated with HoneyBook or Dubsado. Product names belong to their owners.
      </footer>
    </div>
  );
}
