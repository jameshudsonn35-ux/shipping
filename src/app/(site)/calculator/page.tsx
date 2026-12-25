import type { Metadata } from "next";
import { Calculator } from "@/components/calculator";
import { LocalizedContent } from "@/components/localized-text";
import { PageHero } from "@/components/ui";
import { countryOptions, currencyOptions } from "@/lib/public-data";
import { getServices } from "@/lib/services/platform";

export const metadata: Metadata = { title: "Shipping calculator", description: "Estimate the price of an international or domestic shipment, with fuel, options and import charges itemised." };

export default async function CalculatorPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const [{ service }, countries, currencies, services] = await Promise.all([searchParams, countryOptions(), currencyOptions(), getServices()]);
  const priced = services.filter((item) => !item.quoteOnly && ["international", "domestic"].includes(item.scope));
  return (
    <LocalizedContent><>
      <PageHero title="What will it cost?" intro="Enter the route and the sealed package. We compare every service that fits." />
      <section className="wrap pb-20">
        <Calculator countries={countries} currencies={currencies} services={priced.map(({ slug, name }) => ({ slug, name }))} initialService={priced.some((item) => item.slug === service) ? service : undefined} />
      </section>
    </></LocalizedContent>
  );
}
