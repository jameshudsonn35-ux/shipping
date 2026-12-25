import Image from "next/image";
import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { ArrowRight, Plus } from "lucide-react";
import { db } from "@/db";
import { faqs, slides, testimonials } from "@/db/schema";
import { Hero, Testimonials } from "@/components/hero";
import { TrackForm } from "@/components/track-form";
import { CoverageMap, RhumbLines } from "@/components/maps";
import { ServiceIcon } from "@/components/service-icon";
import { ProgressRail, Timeline } from "@/components/shipment-view";
import { LocalizedContent, LocalizedText } from "@/components/localized-text";
import { coverage, mapCountries } from "@/lib/public-data";
import { getServices, getSettings } from "@/lib/services/platform";

const STEPS = [
  ["Book your shipment", "Enter the route, the people and the package. The price is itemised before you confirm."],
  ["Prepare your package", "Pack it well and print the label from your dashboard."],
  ["Hand it over", "Schedule a pickup or bring it to a counter."],
  ["We transport it", "Each facility scans it, checks the documents and sends it on."],
  ["Track every scan", "You and the recipient follow the same record."],
  ["Delivery confirmed", "We record who received it, with a signature or photo."],
];

const REASONS = [
  ["Costs you can read", "Freight, fuel, options and tax are separate lines. Import charges are shown as their own estimate."],
  ["Coverage we stand behind", "A country appears on our map only when we have an active route to it."],
  ["Confirmed scans, not guesses", "Tracking shows the last place a package was scanned, with the time."],
  ["Careful handling", "Tell us if a package is fragile or must stay upright, and the courier sees it too."],
  ["Delivery on your terms", "Pickup or drop-off, instructions for the courier, and another date if nobody is home."],
  ["People who answer", "Every message gets a reference and stays with the shipment it is about."],
];

export default async function HomePage() {
  const [slideRows, services, countries, faqRows, reviews, settings] = await Promise.all([
    db.select().from(slides).where(eq(slides.active, true)).orderBy(asc(slides.sortOrder)),
    getServices(),
    coverage(),
    db.select().from(faqs).where(and(eq(faqs.published, true), eq(faqs.featured, true))).orderBy(asc(faqs.sortOrder)),
    db.select().from(testimonials).where(eq(testimonials.published, true)).orderBy(asc(testimonials.sortOrder)),
    getSettings(),
  ]);
  const photos: Record<string, string> = { "international-express": "/images/air-delivery.jpg", "sea-freight": "/images/sea-delivery.jpg" };
  const featured = services.filter((service) => photos[service.slug]);
  const others = services.filter((service) => !photos[service.slug]);
  const day = (offset: number, hour: number) => new Date(Date.UTC(2026, 2, 10 + offset, hour, 20));
  const origins = countries.filter((country) => country.originEnabled).length;
  const destinations = countries.filter((country) => country.destinationEnabled).length;

  return (
    <LocalizedContent><>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name: settings["company.name"], email: settings["company.email"], telephone: settings["company.phone"], address: settings["company.address"] }).replace(/</g, "\\u003c") }}
      />
      {slideRows.length > 0 ? <Hero slides={slideRows} /> : <div className="h-40 bg-ink" />}

      <section className="wrap relative z-20 -mt-20" aria-label="Track a shipment">
        <div className="grid gap-6 rounded-card bg-ink p-6 text-cream shadow-lift sm:p-8 lg:grid-cols-[1fr_1.9fr] lg:items-center lg:gap-12">
          <div>
              <h2 className="text-2xl font-bold"><LocalizedText text="Where is your package?" /></h2>
              <p className="mt-1.5 text-cream/70"><LocalizedText text="No account needed. Enter the number from your confirmation." /></p>
          </div>
          <TrackForm dark />
        </div>
      </section>

      <section className="wrap py-20 sm:py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 className="max-w-2xl text-4xl leading-[1.05] font-bold sm:text-5xl"><LocalizedText text="One envelope or a full container." /></h2>
          <Link href="/services" className="link text-lg"><LocalizedText text="Compare all services" /></Link>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {featured.map((service) => (
            <Link key={service.id} href={`/services/${service.slug}`} className="group relative isolate flex min-h-[340px] flex-col justify-end overflow-hidden rounded-card bg-ink p-6 text-cream sm:p-8">
              <Image src={photos[service.slug]} alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="-z-10 object-cover transition duration-700 group-hover:scale-[1.03]" />
              <span className="absolute inset-0 -z-10 bg-linear-to-t from-ink via-ink/55 to-ink/5" />
              <h3 className="text-2xl font-bold"><LocalizedText text={service.name} /></h3>
              <p className="mt-1.5 max-w-sm text-cream/80"><LocalizedText text={service.summary} /></p>
              <span className="mt-4 inline-flex items-center gap-2 font-semibold"><LocalizedText text="Learn more" /> <ArrowRight className="size-4 text-burnt transition-transform group-hover:translate-x-1" aria-hidden="true" /></span>
            </Link>
          ))}
        </div>
        <ul className="mt-5 grid gap-px overflow-hidden rounded-card border border-sand bg-sand sm:grid-cols-2 lg:grid-cols-4">
          {others.map((service) => (
            <li key={service.id}>
              <Link href={`/services/${service.slug}`} className="group flex h-full flex-col bg-white p-6 transition-colors hover:bg-[#fbf7f0]">
                <ServiceIcon name={service.icon} className="size-7 transition-transform duration-300 group-hover:-translate-y-1" />
                <h3 className="mt-6 text-lg font-bold"><LocalizedText text={service.name} /></h3>
                <p className="mt-1 flex-1 text-muted-deep"><LocalizedText text={service.summary} /></p>
                <span className="mt-4 text-[15px] font-semibold underline decoration-burnt decoration-2 underline-offset-[6px]"><LocalizedText text="Learn more" /></span>
              </Link>
            </li>
          ))}
          <li>
            <Link href="/calculator" className="group flex h-full flex-col justify-between gap-8 bg-ink p-6 text-cream">
              <p className="font-display text-xl font-bold"><LocalizedText text="Not sure which one? Compare prices for your package." /></p>
              <span className="inline-flex items-center gap-2 font-semibold"><LocalizedText text="Open the calculator" /> <ArrowRight className="size-4 text-burnt transition-transform group-hover:translate-x-1" aria-hidden="true" /></span>
            </Link>
          </li>
        </ul>
      </section>

      <section className="border-y border-sand bg-white py-20 sm:py-24">
        <div className="wrap rise">
          <h2 className="max-w-xl text-4xl leading-[1.05] font-bold sm:text-5xl"><LocalizedText text="Six steps from your door to theirs." /></h2>
          <ol className="mt-12 grid gap-y-0 md:grid-cols-3 md:gap-y-12 lg:grid-cols-6">
            {STEPS.map(([title, body], index) => (
              <li key={title} className="relative flex gap-5 pb-9 last:pb-0 md:block md:pr-6 md:pb-0">
                <span className="absolute top-10 bottom-0 left-[19px] w-px bg-ink/25 last:hidden md:top-[19px] md:right-0 md:bottom-auto md:left-0 md:h-px md:w-full" aria-hidden="true" />
                <span className={`relative grid size-10 shrink-0 place-items-center rounded-full font-display font-bold ${index === 5 ? "bg-burnt text-white" : "bg-ink text-cream"}`}>{index + 1}</span>
                <div className="md:mt-5">
                  <h3 className="text-lg font-bold"><LocalizedText text={title} /></h3>
                  <p className="mt-1 text-[15px] text-muted-deep"><LocalizedText text={body} /></p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="relative overflow-hidden py-20 sm:py-28">
        <RhumbLines className="text-ink/[0.07]" />
        <div className="wrap relative">
          <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr] lg:items-end">
            <h2 className="text-4xl leading-[1.05] font-bold sm:text-5xl"><LocalizedText text="Where we deliver today." /></h2>
            <p className="text-lg text-muted-deep"><LocalizedText text="Pickup in {{origins}} countries, delivery to {{destinations}}. The map comes straight from our active routes." values={{ origins, destinations }} /></p>
          </div>
          <div className="rise mt-8"><CoverageMap countries={mapCountries(countries)} /></div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-5 border-t border-ink/15 pt-6">
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
              <li className="flex items-center gap-2"><span className="size-3 bg-burnt" /><LocalizedText text="Pickup and delivery" /></li>
              <li className="flex items-center gap-2"><span className="size-3 bg-[#dda184]" /><LocalizedText text="Delivery only" /></li>
              <li className="flex items-center gap-2"><span className="size-3 bg-[#ddd2c0]" /><LocalizedText text="Not served yet" /></li>
            </ul>
            <Link href="/coverage" className="btn btn-ink"><LocalizedText text="See services by country" /></Link>
          </div>
        </div>
      </section>

      <section className="bg-ink py-20 text-cream sm:py-28">
        <div className="wrap grid items-center gap-12 lg:grid-cols-[1fr_1.25fr]">
          <div>
            <h2 className="text-4xl leading-[1.05] font-bold sm:text-5xl"><LocalizedText text="A tracking page you can forward." /></h2>
            <p className="mt-5 text-lg text-cream/75"><LocalizedText text="Sender and recipient see the same record: each scan, each date, and anything that needs attention. Personal details stay masked until someone confirms who they are." /></p>
            <Link href="/track" className="btn btn-accent mt-8"><LocalizedText text="Track a shipment" /></Link>
          </div>
          <figure className="rise">
            <div className="rounded-card bg-white p-5 text-ink sm:p-8">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-sand pb-4"><p className="font-display text-lg font-bold"><LocalizedText text="Rotterdam to Sydney" /></p><p className="text-sm text-muted-deep"><LocalizedText text="Example shipment" /></p></div>
              <ProgressRail status="in_transit" resumeStatus={null} international />
              <div className="mt-8">
                <Timeline
                  status="in_transit" resumeStatus={null} international
                  events={[
                    { id: "1", status: "picked_up", title: "Package picked up", description: "", location: "Rotterdam", source: "courier", occurredAt: day(0, 9) },
                    { id: "2", status: "departed_origin", title: "Departed origin country", description: "", location: "Rotterdam", source: "staff", occurredAt: day(1, 22) },
                    { id: "3", status: "in_transit", title: "In international transit", description: "Transferred to the onward flight.", location: "Singapore", source: "staff", occurredAt: day(3, 5) },
                  ]}
                />
              </div>
            </div>
            <figcaption className="mt-3 text-sm text-cream/60"><LocalizedText text="Illustration of the tracking page. This is not a real shipment." /></figcaption>
          </figure>
        </div>
      </section>

      <section className="wrap py-20 sm:py-28">
        <h2 className="max-w-2xl text-4xl leading-[1.05] font-bold sm:text-5xl"><LocalizedText text="Why people send with us." /></h2>
        <dl className="mt-10 grid border-t border-ink/20 md:grid-cols-2 md:gap-x-14">
          {REASONS.map(([title, body]) => (
            <div key={title} className="border-b border-ink/20 py-6"><dt className="font-display text-xl font-bold"><LocalizedText text={title} /></dt><dd className="mt-1.5 max-w-lg text-muted-deep"><LocalizedText text={body} /></dd></div>
          ))}
        </dl>
      </section>

      <section className="bg-white">
        <div className="mx-auto grid max-w-[1600px] lg:grid-cols-2">
          <div className="relative min-h-[320px] lg:min-h-[600px]"><Image src="/images/business.jpg" alt="Shop owner packing pottery into boxes in her studio" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" /></div>
          <div className="px-5 py-14 sm:px-12 lg:px-16 lg:py-20">
            <h2 className="text-4xl leading-[1.05] font-bold sm:text-5xl"><LocalizedText text="Shipping every week? Ship on account." /></h2>
            <p className="mt-5 max-w-lg text-lg text-muted-deep"><LocalizedText text="Approved businesses book without paying up front and settle by invoice." /></p>
            <ul className="mt-8 max-w-lg divide-y divide-sand border-y border-sand">
              {["Bulk and palletised shipping", "Scheduled pickups for every booking", "Saved senders and recipients", "Every shipment and invoice in one dashboard", "Direct line to business support"].map((item) => <li key={item} className="py-3.5 font-medium"><LocalizedText text={item} /></li>)}
            </ul>
            <Link href="/business" className="btn btn-ink mt-8"><LocalizedText text="Shipping for business" /></Link>
          </div>
        </div>
      </section>

      {reviews.length > 0 && <section className="wrap py-20 sm:py-28">      <h2 className="sr-only"><LocalizedText text="What customers say" /></h2><Testimonials items={reviews} /></section>}

      <section className="wrap grid gap-10 py-20 sm:py-28 lg:grid-cols-[1fr_1.7fr]">
        <div>
          <h2 className="text-4xl leading-[1.05] font-bold sm:text-5xl"><LocalizedText text="Good to know before you ship." /></h2>
          <Link href="/faq" className="link mt-5 inline-block text-lg"><LocalizedText text="Read all questions" /></Link>
        </div>
        <div className="border-t border-ink/20">
          {faqRows.map((faq) => (
            <details key={faq.id} className="group border-b border-ink/20">
              <summary className="flex items-center justify-between gap-6 py-5 font-display text-lg font-semibold"><LocalizedText text={faq.question} /><Plus className="size-5 shrink-0 transition-transform duration-300 group-open:rotate-45" aria-hidden="true" /></summary>
              <p className="max-w-2xl pb-6 text-muted-deep"><LocalizedText text={faq.answer} /></p>
            </details>
          ))}
        </div>
      </section>

      <section className="wrap pb-14">
        <div className="relative overflow-hidden rounded-card bg-burnt px-6 py-16 text-white sm:px-14 sm:py-24">
          <RhumbLines className="text-white/20" />
          <div className="relative max-w-2xl">
            <h2 className="text-[42px] leading-[1.02] font-bold sm:text-6xl"><LocalizedText text="Send your first package." /></h2>
            <p className="mt-5 text-lg font-medium"><LocalizedText text="Tell us where it is going. You will see the price before you create an account." /></p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/calculator" className="btn btn-ink min-h-12 px-6"><LocalizedText text="Get a price" /></Link>
              <Link href="/dashboard/book" className="btn min-h-12 border border-white/70 px-6 hover:bg-white hover:text-ink"><LocalizedText text="Book a shipment" /></Link>
            </div>
          </div>
        </div>
      </section>
    </></LocalizedContent>
  );
}
