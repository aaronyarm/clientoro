/** Quiet placeholder shown while a page's data streams in. */
export function LoadingText({ children = "Loading" }: { children?: string }) {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">{children}</span>
      <div className="h-12 w-72 max-w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-4 w-96 max-w-full animate-pulse rounded bg-muted" />
      <div className="mt-8 h-48 animate-pulse rounded-2xl bg-muted/70" />
    </div>
  );
}
