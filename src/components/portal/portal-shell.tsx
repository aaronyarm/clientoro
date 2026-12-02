import type { ReactNode } from "react";
import { LogoMark } from "@/components/logo";

/** Frame for client-facing pages: the studio's name up top, a quiet footer. */
export function PortalShell({ studioName, children }: { studioName: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <div aria-hidden className="grid h-1.5 grid-cols-4">
        <span className="bg-stage-inquiry" />
        <span className="bg-stage-proposal" />
        <span className="bg-stage-booked" />
        <span className="bg-stage-delivered" />
      </div>
      <header className="mx-auto w-full max-w-3xl px-5 pt-8 pb-4 sm:px-8">
        <p className="text-sm text-muted-foreground">{studioName}</p>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-20 sm:px-8">{children}</main>
      <footer className="mx-auto flex w-full max-w-3xl items-center gap-2 border-t border-border px-5 py-6 text-xs text-muted-foreground sm:px-8">
        <LogoMark className="size-4" />
        Sent with Clientoro, open-source client management.
      </footer>
    </div>
  );
}

export function PortalNotice({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-20">
      <h1 className="type-display text-4xl">{title}</h1>
      <p className="mt-4 leading-relaxed text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}
