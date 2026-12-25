/**
 * All arithmetic happens on integer minor units (cents).
 * Database values are decimal strings; floats are never stored or summed.
 */

export function toCents(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const text = String(value).trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) throw new Error(`Invalid monetary value: ${text}`);
  const [, sign, whole, fraction = ""] = match;
  const padded = (fraction + "000").slice(0, 3);
  const cents = Number(whole) * 100 + Number(padded.slice(0, 2)) + (Number(padded[2]) >= 5 ? 1 : 0);
  return sign ? -cents : cents;
}

export function fromCents(cents: number): string {
  const rounded = Math.round(cents);
  const abs = Math.abs(rounded);
  return `${rounded < 0 ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Applies a decimal percentage such as "7.5" to an amount in cents. */
export function percentOf(cents: number, percent: string | number): number {
  const scaled = Math.round(Number(percent) * 10_000);
  return Math.round((cents * scaled) / 1_000_000);
}

/** Converts via USD using "units per USD" rates. */
export function convertCents(cents: number, fromPerUsd: string, toPerUsd: string): number {
  if (fromPerUsd === toPerUsd) return cents;
  return Math.round((cents * Number(toPerUsd)) / Number(fromPerUsd));
}

export function formatMoney(value: string | number | null | undefined, currency: string): string {
  const amount = Number(value ?? 0);
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).format(amount) + ` ${currency}`;
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}
