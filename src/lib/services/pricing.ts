import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { rateRules, surcharges, taxRules, type PricingSnapshot, type Service } from "@/db/schema";
import { convertCents, fromCents, percentOf, toCents } from "@/lib/money";
import { getCountries, getRates, getServices } from "./platform";
import { ActionError } from "@/lib/auth";

export type PackageInput = { quantity: number; weightKg: number; lengthCm: number; widthCm: number; heightCm: number };
export type QuoteInput = {
  originCountry: string;
  destinationCountry: string;
  category: string;
  declaredValue: string;
  currency: string;
  packages: PackageInput[];
  serviceSlug?: string;
  addOns?: string[];
};

export type AddOn = { code: string; name: string; description: string; amount: string };
export type QuoteOption = {
  slug: string;
  name: string;
  method: string;
  summary: string;
  minDays: number | null;
  maxDays: number | null;
  currency: string;
  total: string;
  addOns: AddOn[];
  pricing: PricingSnapshot;
};
export type QuoteResult = { options: QuoteOption[]; quoteOnly: { slug: string; name: string }[]; excluded: { name: string; reason: string }[] };

const toGrams = (kg: number) => Math.round(kg * 1000);
const kg = (grams: number) => (grams / 1000).toFixed(2);

export function weigh(packages: PackageInput[], divisor: number) {
  let actual = 0;
  let volumetric = 0;
  for (const item of packages) {
    actual += toGrams(item.weightKg) * item.quantity;
    volumetric += Math.round((item.lengthCm * item.widthCm * item.heightCm * 1000) / divisor) * item.quantity;
  }
  // The greater weight is charged, rounded up to the next 0.5 kg.
  const billable = Math.max(500, Math.ceil(Math.max(actual, volumetric) / 500) * 500);
  return { actual, volumetric, billable };
}

/** Duties and taxes from destination-country rules. Always an estimate until customs assesses the goods. */
export async function estimateImport(destination: string, category: string, declaredCents: number, shippingCents: number, currency: string) {
  if (category === "Documents" || declaredCents <= 0) return [];
  const rates = await getRates();
  const rules = await db.select().from(taxRules).where(and(eq(taxRules.countryCode, destination), eq(taxRules.appliesTo, "import"), eq(taxRules.active, true)));
  const lines: { kind: string; label: string; cents: number }[] = [];
  let dutyTotal = 0;
  const order = ["import_duty", "customs", "vat", "local"];
  for (const rule of rules.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))) {
    const threshold = convertCents(toCents(rule.threshold), rates.get(rule.thresholdCurrency) ?? "1", rates.get(currency) ?? "1");
    if (declaredCents <= threshold) continue;
    const isTax = rule.kind === "vat" || rule.kind === "local";
    const cents = percentOf(isTax ? declaredCents + shippingCents + dutyTotal : declaredCents, rule.percent);
    if (!isTax) dutyTotal += cents;
    if (cents > 0) lines.push({ kind: rule.kind, label: `${rule.name} (${Number(rule.percent)}%)`, cents });
  }
  return lines;
}

function exclusion(service: Service, input: QuoteInput, billable: number): string | null {
  if (service.documentsOnly && input.category !== "Documents") return "Documents only";
  if (billable > Number(service.maxWeightKg) * 1000) return `Over the ${Number(service.maxWeightKg)} kg limit`;
  if (input.packages.some((item) => Math.max(item.lengthCm, item.widthCm, item.heightCm) > service.maxLengthCm)) return `A side is longer than ${service.maxLengthCm} cm`;
  return null;
}

export async function getQuote(input: QuoteInput): Promise<QuoteResult> {
  const [allCountries, services, rates, allSurcharges] = await Promise.all([
    getCountries(),
    getServices(),
    getRates(),
    db.select().from(surcharges).where(eq(surcharges.active, true)),
  ]);
  const origin = allCountries.find((country) => country.code === input.originCountry);
  const destination = allCountries.find((country) => country.code === input.destinationCountry);
  if (!origin?.originEnabled) throw new ActionError("We do not collect from this origin country yet.");
  if (!destination?.destinationEnabled) throw new ActionError("We do not deliver to this destination country yet.");
  const targetRate = rates.get(input.currency);
  if (!targetRate) throw new ActionError("That currency is not available.");

  const domestic = origin.code === destination.code;
  const scope = domestic ? "domestic" : "international";
  const declared = toCents(input.declaredValue || "0");
  const result: QuoteResult = { options: [], quoteOnly: [], excluded: [] };

  const rules = await db
    .select()
    .from(rateRules)
    .where(and(eq(rateRules.active, true), eq(rateRules.originZone, domestic ? "DOMESTIC" : origin.zone), eq(rateRules.destinationZone, domestic ? "DOMESTIC" : destination.zone)))
    .orderBy(asc(rateRules.minWeightKg));
  const shippingTaxes = domestic
    ? await db.select().from(taxRules).where(and(eq(taxRules.countryCode, origin.code), eq(taxRules.appliesTo, "shipping"), eq(taxRules.active, true)))
    : [];

  for (const service of services) {
    if (service.scope !== scope) continue;
    if (input.serviceSlug && service.slug !== input.serviceSlug) continue;
    const weights = weigh(input.packages, service.volumetricDivisor);
    const reason = exclusion(service, input, weights.billable);
    if (reason) {
      result.excluded.push({ name: service.name, reason });
      continue;
    }
    if (service.quoteOnly) {
      result.quoteOnly.push({ slug: service.slug, name: service.name });
      continue;
    }
    const rule = rules.find((item) => item.serviceId === service.id && weights.billable > Number(item.minWeightKg) * 1000 && weights.billable <= Number(item.maxWeightKg) * 1000);
    if (!rule) {
      result.excluded.push({ name: service.name, reason: "No rate configured for this route and weight" });
      continue;
    }
    const sourceRate = rates.get(rule.currency) ?? "1";
    const convert = (cents: number, from = sourceRate) => convertCents(cents, from, targetRate);
    const freight = convert(toCents(rule.baseFee) + Math.round((toCents(rule.perKg) * weights.billable) / 1000));
    const lines: PricingSnapshot["lines"] = [{ code: "freight", label: `${service.name}, ${kg(weights.billable)} kg`, kind: "shipping", amount: fromCents(freight) }];
    let subtotal = freight;
    const addOns: AddOn[] = [];
    for (const surcharge of allSurcharges.filter((item) => item.scope === "all" || item.scope === scope)) {
      const cents =
        surcharge.calculation === "percent_shipping"
          ? percentOf(freight, surcharge.amount)
          : surcharge.calculation === "percent_declared"
            ? percentOf(declared, surcharge.amount)
            : convert(Math.round(Number(surcharge.amount) * 100), rates.get(surcharge.currency) ?? "1");
      if (cents <= 0) continue;
      if (surcharge.optional) addOns.push({ code: surcharge.code, name: surcharge.name, description: surcharge.description, amount: fromCents(cents) });
      if (!surcharge.optional || input.addOns?.includes(surcharge.code)) {
        lines.push({ code: surcharge.code, label: surcharge.name, kind: "surcharge", amount: fromCents(cents) });
        subtotal += cents;
      }
    }
    let total = subtotal;
    for (const tax of shippingTaxes) {
      const cents = percentOf(subtotal, tax.percent);
      lines.push({ code: `tax_${tax.kind}`, label: `${tax.name} (${Number(tax.percent)}%)`, kind: "tax", amount: fromCents(cents) });
      total += cents;
    }
    const importLines = domestic ? [] : await estimateImport(destination.code, input.category, declared, subtotal, input.currency);
    result.options.push({
      slug: service.slug,
      name: service.name,
      method: service.method,
      summary: service.summary,
      minDays: service.minDays,
      maxDays: service.maxDays,
      currency: input.currency,
      total: fromCents(total),
      addOns,
      pricing: {
        serviceName: service.name,
        billableKg: kg(weights.billable),
        actualKg: kg(weights.actual),
        volumetricKg: kg(weights.volumetric),
        divisor: service.volumetricDivisor,
        baseCurrency: rule.currency,
        exchangeRate: String(Number(targetRate) / Number(sourceRate)),
        lines,
        importEstimate: importLines.map((line) => ({ label: line.label, amount: fromCents(line.cents) })),
        quotedAt: new Date().toISOString(),
      },
    });
  }
  result.options.sort((a, b) => toCents(a.total) - toCents(b.total));
  return result;
}
