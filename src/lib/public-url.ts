/** Absolute URL for links sent to clients. Uses APP_URL. */
export function publicUrl(path: string): string {
  const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path}`;
}
