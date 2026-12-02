export function LoadingText({ children = "Loading…" }: { children?: string }) {
  return <p className="text-muted">{children}</p>;
}
