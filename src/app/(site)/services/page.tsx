import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/ui";
import { ServiceIcon } from "@/components/service-icon";
import { daysRange } from "@/lib/format";
import { LocalizedContent } from "@/components/localized-text";
import { getServices } from "@/lib/services/platform";

export const metadata: Metadata = { title: "Shipping services", description: "Compare express, standard, domestic, air and sea freight services, with delivery ranges and package limits." };

export default async function ServicesPage() {
  const services = await getServices();
  return (
    <LocalizedContent><>
      <PageHero title="Shipping services" intro="Compare how each one travels, how long it usually takes and what it can carry. Prices depend on your route and package." />
      <section className="wrap pb-24">
        <ul className="border-t border-ink/20">
          {services.map((service) => {
            const priced = !service.quoteOnly && ["international", "domestic"].includes(service.scope);
            return (
              <li key={service.id} className="grid gap-6 border-b border-ink/20 py-9 lg:grid-cols-[1.4fr_1.5fr_auto] lg:gap-12">
                <div className="flex gap-5">
                  <ServiceIcon name={service.icon} className="mt-1 size-8 shrink-0" />
                  <div><h2 className="text-2xl font-bold"><Link href={`/services/${service.slug}`} className="decoration-burnt decoration-2 underline-offset-8 hover:underline">{service.name}</Link></h2><p className="mt-2 text-muted-deep">{service.description}</p></div>
                </div>
                <dl className="grid grid-cols-2 content-start gap-x-6 gap-y-4 text-[15px]">
                  <div><dt className="text-muted-deep">Travels by</dt><dd className="font-medium">{service.method}</dd></div>
                  <div><dt className="text-muted-deep">Delivery estimate</dt><dd className="font-medium">{service.scope === "addon" ? "Part of your booking" : daysRange(service.minDays, service.maxDays)}</dd></div>
                  <div className="col-span-2"><dt className="text-muted-deep">Limits</dt><dd className="font-medium">{service.limitations}</dd></div>
                </dl>
                <div className="flex flex-wrap items-start gap-3 lg:w-44 lg:flex-col">
                  {priced ? <Link href={`/calculator?service=${service.slug}`} className="btn btn-accent lg:w-full">Get a price</Link> : service.scope === "addon" ? <Link href="/dashboard/book" className="btn btn-accent lg:w-full">Book a pickup</Link> : <Link href="/contact?category=Quote+request" className="btn btn-ink lg:w-full">Ask for a quote</Link>}
                  <Link href={`/services/${service.slug}`} className="btn btn-line lg:w-full">Details</Link>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </></LocalizedContent>
  );
}
