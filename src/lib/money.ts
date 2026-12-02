/**
 * Money is stored as integer minor units (cents, pence) plus an ISO 4217 code.
 * Never do arithmetic on floats; convert only at the edges (input, display).
 */

/** Number of minor-unit digits for a currency (2 for USD, 0 for JPY, 3 for BHD). */
export function currencyExponent(currency: string): number {
  return (
    new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}

export function formatMoney(amount: number, currency: string, locale = "en-US"): string {
  const exponent = currencyExponent(currency);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  }).format(amount / 10 ** exponent);
}

/**
 * Parses a typed amount like "1,250.50" or "1250" into minor units, without
 * floating-point maths. Returns null for anything that is not a plain,
 * non-negative amount with at most the currency's number of decimals.
 */
export function parseMoney(input: string, currency: string): number | null {
  const exponent = currencyExponent(currency);
  const cleaned = input.trim().replace(/[\s,]/g, "");
  const match = /^(\d+)(?:\.(\d*))?$/.exec(cleaned);
  if (!match) return null;
  const [, whole, fraction = ""] = match;
  if (fraction.length > exponent) return null;
  const minor =
    BigInt(whole) * BigInt(10) ** BigInt(exponent) + BigInt(fraction.padEnd(exponent, "0") || "0");
  if (minor > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(minor);
}

/** Minor units to a plain input value, e.g. 125050 USD -> "1250.50". */
export function toMoneyInput(amount: number, currency: string): string {
  const exponent = currencyExponent(currency);
  if (exponent === 0) return String(amount);
  const s = String(amount).padStart(exponent + 1, "0");
  return `${s.slice(0, -exponent)}.${s.slice(-exponent)}`;
}

export function lineTotal(line: { quantity: number; unitAmount: number }): number {
  return line.quantity * line.unitAmount;
}

export function sumLines(lines: { quantity: number; unitAmount: number }[]): number {
  return lines.reduce((total, line) => total + lineTotal(line), 0);
}
