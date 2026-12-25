import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { coverage } from "@/lib/public-data";
import { db } from "@/db";
import { locations } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getSettings } from "@/lib/services/platform";
import { LocalizedContent, LocalizedText } from "@/components/localized-text";

export const metadata: Metadata = { title: "About us", description: "Why we built a courier around clear prices, confirmed scans and honest coverage." };

const VALUES = [
  ["Say what we know", "If the last scan was yesterday in Dubai, that is what we show. We do not invent progress."],
  ["Show the whole price", "Charges are itemised, and anything customs may add is marked as an estimate."],
  ["Protect people’s details", "Names, addresses and phone numbers are masked until someone confirms who they are."],
  ["Own the hard days", "Delays and holds appear on the tracking page with the reason and what happens next."],
];

export default async function AboutPage() {
  const settings = await getSettings();
  const [countries, facilities] = await Promise.all([coverage(), db.select().from(locations).where(and(eq(locations.active, true), eq(locations.type, "facility")))]);
  return (
    <LocalizedContent><>
      <section className="wrap grid gap-10 pt-12 pb-14 sm:pt-20 lg:grid-cols-[1.5fr_1fr] lg:items-end">
        <h1 className="text-[42px] leading-[1.02] font-bold sm:text-7xl">Named after the maps that got ships home.</h1>
        <p className="text-lg text-muted-deep"><LocalizedText text="A {{company}} was a working chart. Sailors drew it from places they had actually been, then added lines for every known bearing between ports. We run our courier network the same way." values={{ company: settings["company.name"] }} /></p>
      </section>
      <div className="relative h-[300px] sm:h-[520px]"><Image src="/images/about-hero.jpg" alt="Container ship being loaded at a port at dawn" fill priority sizes="100vw" className="object-cover" /></div>

      <section className="wrap grid gap-12 py-20 sm:py-28 lg:grid-cols-2">
        <div><h2 className="text-3xl font-bold sm:text-4xl">Our mission</h2><p className="mt-4 text-lg text-muted-deep">Make sending something abroad as clear as handing it to a neighbour. You should know the price, the route and the person responsible at every point.</p></div>
        <div><h2 className="text-3xl font-bold sm:text-4xl">Our vision</h2><p className="mt-4 text-lg text-muted-deep">A small studio in Leeds and a manufacturer in Lagos should be able to reach the same customers, with the same information and the same care.</p></div>
      </section>

      <section className="bg-ink py-20 text-cream sm:py-28">
        <div className="wrap">
          <h2 className="max-w-2xl text-4xl leading-[1.05] font-bold sm:text-5xl">Four rules we work by.</h2>
          <dl className="mt-10 grid gap-x-14 border-t border-cream/20 md:grid-cols-2">{VALUES.map(([title, body]) => <div key={title} className="border-b border-cream/20 py-7"><dt className="font-display text-xl font-bold">{title}</dt><dd className="mt-2 text-cream/75">{body}</dd></div>)}</dl>
        </div>
      </section>

      <section className="wrap grid items-center gap-12 py-20 sm:py-28 lg:grid-cols-2">
        <div className="relative aspect-[4/3] overflow-hidden rounded-card"><Image src="/images/about-step1.jpg" alt="Worker scanning parcels on a sorting conveyor" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover object-right" /></div>
        <div>
          <h2 className="text-4xl leading-[1.05] font-bold">How a package crosses a border</h2>
          <p className="mt-5 text-lg text-muted-deep">Our own couriers collect and deliver. Between countries, packages move through our facilities and with partner carriers. When a partner reports a scan, the tracking page names them.</p>
          <p className="mt-4 text-lg text-muted-deep"><LocalizedText text="Export documents are checked before departure, because most customs delays start with a vague description or a missing value." /></p>
          <dl className="mt-8 grid grid-cols-2 gap-6 border-t border-ink/20 pt-6">
            <div><dt className="text-muted-deep"><LocalizedText text="Countries served" /></dt><dd className="font-display text-4xl font-bold">{countries.length}</dd></div>
            <div><dt className="text-muted-deep"><LocalizedText text="Facilities" /></dt><dd className="font-display text-4xl font-bold">{facilities.length}</dd></div>
          </dl>
          <Link href="/coverage" className="link mt-6 inline-block text-lg"><LocalizedText text="See the full network" /></Link>
        </div>
      </section>

      <section className="wrap grid items-center gap-12 pb-16 lg:grid-cols-2">
        <div>
          <h2 className="text-4xl leading-[1.05] font-bold"><LocalizedText text="The people you will meet" /></h2>
          <p className="mt-5 text-lg text-muted-deep"><LocalizedText text="Couriers see only the jobs assigned to them, with your instructions in front of them. Operations staff watch for delays and address problems. Finance checks each bank transfer by hand before marking it as paid." /></p>
          <p className="mt-4 text-lg text-muted-deep"><LocalizedText text="Every important change is logged with a name and a time, so there is always someone who can explain what happened." /></p>
          <Link href="/contact" className="btn btn-ink mt-8"><LocalizedText text="Talk to us" /></Link>
        </div>
        <div className="relative aspect-[4/3] overflow-hidden rounded-card"><Image src="/images/about-step2.jpg" alt="Courier handing a parcel to a customer at the front door" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover object-right" /></div>
      </section>
    </></LocalizedContent>
  );
}
