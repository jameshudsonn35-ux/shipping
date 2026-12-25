import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { rateRules, shippingServices } from "@/db/schema";
import type { CountryOption } from "@/components/calculator";
import type { MapCountry } from "@/components/maps";
import { getCountries, getRates } from "./services/platform";

export async function countryOptions(): Promise<CountryOption[]> {
  return (await getCountries())
    .filter((country) => country.originEnabled || country.destinationEnabled)
    .map((country) => ({ code: country.code, name: country.name, currency: country.currency, origin: country.originEnabled, destination: country.destinationEnabled, postalRequired: country.postalRequired, callingCode: country.callingCode }));
}

export const currencyOptions = async () => [...(await getRates()).keys()].sort((a, b) => (a === "USD" ? -1 : b === "USD" ? 1 : a.localeCompare(b)));

/** Countries with, for each, the services that have an active rate into its zone. */
export async function coverage() {
  const [countries, rules] = await Promise.all([
    getCountries(),
    db
      .selectDistinct({ zone: rateRules.destinationZone, name: shippingServices.name, order: shippingServices.sortOrder })
      .from(rateRules)
      .innerJoin(shippingServices, and(eq(shippingServices.id, rateRules.serviceId), eq(shippingServices.active, true), inArray(shippingServices.scope, ["international", "domestic"])))
      .where(eq(rateRules.active, true))
      .orderBy(asc(shippingServices.sortOrder)),
  ]);
  const names = (zone: string) => rules.filter((rule) => rule.zone === zone).map((rule) => rule.name);
  return countries
    .filter((country) => country.originEnabled || country.destinationEnabled)
    .map((country) => ({ ...country, services: country.destinationEnabled ? [...names(country.zone), ...(country.originEnabled ? names("DOMESTIC") : [])] : [] }));
}

export const mapCountries = (rows: Awaited<ReturnType<typeof coverage>>): MapCountry[] =>
  rows.map((country) => ({ code: country.code, numericCode: country.numericCode, name: country.name, lat: country.lat, lng: country.lng, origin: country.originEnabled, destination: country.destinationEnabled }));

export const ZONE_LABELS: Record<string, string> = { AMERICAS: "Americas", EUROPE: "Europe", MIDDLE_EAST: "Middle East", AFRICA: "Africa", ASIA_PACIFIC: "Asia Pacific" };
