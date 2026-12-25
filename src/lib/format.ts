export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "Not set";
  const date = typeof value === "string" && value.length === 10 ? new Date(`${value}T00:00:00Z`) : new Date(value);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "Not set";
  const formatted = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(value));
  return `${formatted} UTC`;
}

export function daysRange(min: number | null, max: number | null): string {
  if (min === null || max === null) return "Confirmed with your quote";
  return min === max ? `${min} business ${min === 1 ? "day" : "days"}` : `${min}–${max} business days`;
}

export const maskPhone = (phone: string) => `••• ••• ${phone.slice(-2)}`;
export const maskEmail = (email: string) => {
  const [name, domain] = email.split("@");
  return domain ? `${name[0]}•••@${domain}` : "•••";
};
export const maskName = (name: string) =>
  name
    .split(/\s+/)
    .map((part, index) => (index === 0 ? part : `${part[0] ?? ""}•••`))
    .join(" ");

export const humanise = (value: string) => {
  const text = value.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Adds business days (Mon–Fri) and returns an ISO date. */
export function addBusinessDays(from: Date, days: number): string {
  const date = new Date(from);
  let remaining = days;
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.getUTCDay();
    if (day !== 0 && day !== 6) remaining -= 1;
  }
  return date.toISOString().slice(0, 10);
}

export const METHOD_LABELS: Record<string, string> = { bank_transfer: "Bank transfer", card: "Debit or credit card", crypto: "Cryptocurrency (automatic)", crypto_manual: "Cryptocurrency (manual)" };

/** Calendar date (UTC) a number of days from today, as YYYY-MM-DD. */
export const isoDay = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
