/**
 * The Fuji morning sky: a dawn-to-dusk gradient cut into contour bands.
 * Deterministic (seeded), so server and client render the same paths.
 */

const STOPS = ["#f4eae2", "#ecc8b8", "#c0b7be", "#7989a7", "#3e5079"];

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function bandPaths(bands: number, seed: number) {
  const rand = seeded(seed);
  const spacing = 100 / bands;
  const lines: string[] = [];
  for (let i = 1; i < bands; i++) {
    const base = i * spacing;
    // Two slow waves per line, kept under a third of the band spacing so lines never cross.
    const a1 = spacing * (0.12 + rand() * 0.18);
    const a2 = spacing * (0.05 + rand() * 0.08);
    const f1 = 1 + rand() * 1.4;
    const f2 = 2.5 + rand() * 2;
    const p1 = rand() * Math.PI * 2;
    const p2 = rand() * Math.PI * 2;
    const pts: string[] = [];
    for (let x = 0; x <= 100; x += 2.5) {
      const t = (x / 100) * Math.PI * 2;
      const y = base + a1 * Math.sin(t * f1 + p1) + a2 * Math.sin(t * f2 + p2);
      pts.push(`${x === 0 ? "M" : "L"}${x} ${y.toFixed(2)}`);
    }
    lines.push(pts.join(" "));
  }
  return lines;
}

export function ContourSky({
  bands = 9,
  seed = 7,
  className = "",
  id = "sky",
}: {
  bands?: number;
  seed?: number;
  className?: string;
  /** Unique per page, so gradient ids don't collide. */
  id?: string;
}) {
  const lines = bandPaths(bands, seed);
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className={className}>
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
          {STOPS.map((c, i) => (
            <stop key={c} offset={i / (STOPS.length - 1)} stopColor={c} />
          ))}
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#${id}-g)`} />
      {lines.map((d, i) => (
        <path key={i} d={`${d} L100 100 L0 100 Z`} fill="#3e5079" fillOpacity={0.035} />
      ))}
      {lines.map((d, i) => (
        <path
          key={`l${i}`}
          d={d}
          fill="none"
          stroke="#ffffff"
          strokeOpacity={0.55}
          strokeWidth={1.1}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
