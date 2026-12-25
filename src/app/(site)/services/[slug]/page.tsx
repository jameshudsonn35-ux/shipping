import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { rateRules } from "@/db/schema";
import { Facts, PageHero, Panel } from "@/components/ui";
import { daysRange } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { getCountries, getServices } from "@/lib/services/platform";
import { LocalizedContent } from "@/components/localized-text";

type Props = { params: Promise<{ slug: string }> };
const find = async (slug: string) => (await getServices()).find((service) => service.slug === slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const service = await find((await params).slug);
  return service ? { title: service.name, description: service.summary } : {};
}

const PHOTOS: Record<string, string> = { Air: "/images/air-delivery.jpg", Sea: "/images/sea-delivery.jpg", Road: "/images/car-delivery1.jpg", "Air and road": "/images/car-delivery2.jpg", "All methods": "/images/car-delivery3.jpg" };

export default async function ServicePage({ params }: Props) {
  const service = await find((await params).slug);
  if (!service) notFound();
  const priced = !service.quoteOnly && ["international", "domestic"].includes(service.scope);
  const [countries, rules] = await Promise.all([getCountries(), db.select().from(rateRules).where(and(eq(rateRules.serviceId, service.id), eq(rateRules.active, true))).orderBy(asc(rateRules.baseFee))]);
  const zones = { from: new Set(rules.map((rule) => rule.originZone)), to: new Set(rules.map((rule) => rule.destinationZone)) };
  const domestic = service.scope === "domestic";
  const origins = countries.filter((country) => country.originEnabled && (!rules.length || domestic || zones.from.has(country.zone)));
  const destinations = countries.filter((country) => (domestic ? country.originEnabled : country.destinationEnabled) && (!rules.length || domestic || zones.to.has(country.zone)));
  const cheapest = rules[0];
  return (
    <LocalizedContent><>
      <PageHero title={service.name} intro={service.description}>
        {priced ? <div className="flex flex-wrap gap-3"><Link href="/dashboard/book" className="btn btn-accent">Book this service</Link><Link href={`/calculator?service=${service.slug}`} className="btn btn-line">Calculate a price</Link></div> : service.scope === "addon" ? <Link href="/dashboard/book" className="btn btn-accent">Book a shipment with pickup</Link> : <Link href="/contact?category=Quote+request" className="btn btn-accent">Ask for a quote</Link>}
      </PageHero>
      <div className="relative h-[260px] sm:h-[420px]"><Image src={PHOTOS[service.method] ?? PHOTOS.Air} alt="" fill priority sizes="100vw" className="object-cover" /></div>
      <section className="wrap grid gap-6 py-16 lg:grid-cols-2">
        <Panel title="At a glance">
          <Facts items={[
            ["Travels by", service.method],
            ["Delivery estimate", service.scope === "addon" ? "Part of your booking" : daysRange(service.minDays, service.maxDays)],
            ["Price", cheapest && priced ? `From ${formatMoney(cheapest.baseFee, cheapest.currency)} plus weight and surcharges` : service.scope === "addon" ? "Included in the shipping price" : "Confirmed in a written quote"],
            ["Volumetric divisor", priced ? service.volumetricDivisor.toLocaleString("en-US") : ""],
            ["Maximum weight", `${Number(service.maxWeightKg).toLocaleString("en-US")} kg`],
            ["Longest side", `${service.maxLengthCm} cm`],
          ]} />
          <p className="mt-5 border-t border-sand pt-4 text-muted-deep">{service.limitations} <Link href="/policies/restricted-items" className="link">Restricted items</Link></p>
        </Panel>
        <Panel title={domestic ? "Available within" : "Where it runs"}>
          {!domestic && <><h3 className="text-sm text-muted">From</h3><p className="mt-1 mb-5 font-medium">{origins.map((country) => country.name).join(", ")}</p><h3 className="text-sm text-muted">To</h3></>}
          <p className="mt-1 font-medium">{destinations.map((country) => country.name).join(", ")}</p>
        </Panel>
      </section>
    </></LocalizedContent>
  );
}
