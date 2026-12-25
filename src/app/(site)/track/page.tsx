import type { Metadata } from "next";
import Link from "next/link";
import { RhumbLines } from "@/components/maps";
import { TrackForm } from "@/components/track-form";
import { db } from "@/db";
import { shipments } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { normaliseTracking } from "@/lib/crypto";
import { statusLabel } from "@/lib/status";
import { LocalizedText } from "@/components/localized-text";

export const metadata: Metadata = { title: "Track a shipment", description: "Enter your tracking number to see every confirmed scan. No account needed." };

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ number?: string }> }) {
  const { number } = await searchParams;
  const demos = await db.select({ number: shipments.trackingNumber, status: shipments.status }).from(shipments).where(eq(shipments.isDemo, true)).orderBy(asc(shipments.trackingNumber)).limit(3);
  return (
    <section className="relative overflow-hidden">
      <RhumbLines className="text-ink/[0.07]" />
      <div className="wrap relative min-h-[62vh] py-16 sm:py-24">
        <h1 className="max-w-3xl text-[42px] leading-[1.02] font-bold sm:text-7xl"><LocalizedText text="Track a shipment" /></h1>
        <p className="mt-5 max-w-xl text-lg text-muted-deep"><LocalizedText text="Enter the number from your confirmation message. It starts with PTL and has 13 characters." /></p>
        <div className="panel mt-9 max-w-3xl p-5 sm:p-7"><TrackForm initial={number ? normaliseTracking(number).slice(0, 20) : ""} /></div>
        <div className="mt-8 flex max-w-3xl flex-wrap justify-between gap-x-10 gap-y-5">
          <p><LocalizedText text="Lost your number?" /> <Link href="/contact?category=Tracking" className="link"><LocalizedText text="Ask support" /></Link></p>
          {demos.length > 0 && <div className="text-[15px]"><p className="text-muted-deep"><LocalizedText text="Demonstration numbers you can try:" /></p><ul className="mt-1.5 space-y-1">{demos.map((demo) => <li key={demo.number}><Link href={`/track/${demo.number}`} className="link code">{demo.number}</Link> <span className="text-muted-deep"><LocalizedText text={statusLabel(demo.status)} /></span></li>)}</ul></div>}
        </div>
      </div>
    </section>
  );
}
