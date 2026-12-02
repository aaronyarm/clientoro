import Link from "next/link";

/** The mark: a square of dawn light crossed by two contour lines. */
export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden className={className}>
      <rect width="28" height="28" fill="#ecc8b8" />
      <path
        d="M0 10.5c5-2.6 9 1.8 14-.6s9-1.8 14 .4"
        fill="none"
        stroke="#3e5079"
        strokeWidth="1.6"
      />
      <path d="M0 18.5c5-2.4 9.5 1.6 14-.6s9.5-1.6 14 .6V28H0z" fill="#3e5079" />
    </svg>
  );
}

export function Logo({ href = "/", tone = "ink" }: { href?: string; tone?: "ink" | "light" }) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-2.5 ${tone === "light" ? "text-dawn" : "text-foreground"}`}
    >
      <LogoMark />
      <span className="text-[1.05rem] font-medium tracking-[-0.01em]">Clientoro</span>
    </Link>
  );
}

/** The wordmark set vertically, reading bottom to top, for the left rail. */
export function VerticalWordmark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`block text-[1.7rem] font-light tracking-[-0.03em] [writing-mode:vertical-rl] rotate-180 ${className}`}
    >
      Clientoro
    </span>
  );
}
