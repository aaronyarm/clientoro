/** Quiet placeholder shown while a page's data streams in. */
export function LoadingText({ children = "Loading" }: { children?: string }) {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">{children}</span>
      <div className="h-14 w-80 max-w-full animate-pulse bg-muted" />
      <div className="h-4 w-96 max-w-full animate-pulse bg-muted" />
      <div className="mt-10 h-48 animate-pulse bg-muted/70" />
    </div>
  );
}
