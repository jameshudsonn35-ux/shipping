import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { LocalizedContent, LocalizedText } from "@/components/localized-text";
import { getSettings } from "@/lib/services/platform";

export const metadata: Metadata = { title: "Business shipping", description: "Invoiced billing, bulk freight and recurring pickups for companies that ship regularly." };

export default async function BusinessPage() {
  const days = (await getSettings())["invoice.due_days"];
  return (
    <LocalizedContent><>
      <section className="grid lg:min-h-[620px] lg:grid-cols-2">
        <div className="flex flex-col justify-center px-5 py-14 sm:px-8 lg:pl-[max(2rem,calc((100vw-1240px)/2+2rem))] lg:pr-16">
          <h1 className="text-[42px] leading-[1.02] font-bold sm:text-6xl">Shipping that keeps up with your orders.</h1>
          <p className="mt-5 max-w-lg text-lg text-muted-deep">One dashboard for every shipment, one invoice trail for finance, and people who know your account.</p>
          <div className="mt-8 flex flex-wrap gap-3"><Link href="/contact?category=Business+account" className="btn btn-accent"><LocalizedText text="Request a business account" /></Link><Link href="/register" className="btn btn-line"><LocalizedText text="Create a login first" /></Link></div>
        </div>
        <div className="relative min-h-[300px]"><Image src="/images/business.jpg" alt="Shop owner packing pottery into boxes in her studio" fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" /></div>
      </section>
      <section id="accounts" className="scroll-mt-20 border-y border-sand bg-white py-20">
        <div className="wrap grid gap-12 lg:grid-cols-[1fr_1.4fr]">
          <h2 className="text-4xl leading-[1.05] font-bold">Business accounts</h2>
          <div className="space-y-6 text-lg text-muted-deep">
            <p><LocalizedText text="With an approved account, a booking is confirmed as soon as you submit it. The tracking number is issued immediately and the invoice is due in {{days}} days." values={{ days }} /></p>
            <ol className="divide-y divide-sand border-y border-sand text-ink">
              {["Create a login with your business name.", "Tell us what you ship, where, and how often.", "We review the request and switch your account to invoiced billing."].map((step, index) => <li key={step} className="flex gap-5 py-4"><span className="font-display font-bold text-burnt-deep">{index + 1}</span><LocalizedText text={step} /></li>)}
            </ol>
          </div>
        </div>
      </section>
      <section id="bulk" className="wrap scroll-mt-20 py-20">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.4fr]">
          <h2 className="text-4xl leading-[1.05] font-bold">Bulk and freight</h2>
          <dl className="border-t border-ink/20">
            {[
              ["Air freight", "Palletised cargo from 30 kg to 1,000 kg can be priced and booked online.", "/services/air-freight"],
              ["Sea freight", "Shared and full containers with sailings confirmed in writing.", "/services/sea-freight"],
              ["Many packages, one booking", "Add up to 20 package sizes to a single shipment, each with its own quantity.", "/dashboard/book"],
              ["Scheduled pickups", "Choose a date and time window for each booking, up to 30 days ahead.", "/services/pickup-and-delivery"],
              ["Fulfilment", "We store, pack and dispatch orders for online shops.", "/services/ecommerce-fulfilment"],
            ].map(([title, body, href]) => <div key={title} className="grid gap-1 border-b border-ink/20 py-5 sm:grid-cols-[1fr_1.6fr]"><dt className="font-display text-lg font-bold"><Link href={href} className="decoration-burnt decoration-2 underline-offset-8 hover:underline"><LocalizedText text={title} /></Link></dt><dd className="text-muted-deep"><LocalizedText text={body} /></dd></div>)}
          </dl>
        </div>
      </section>
    </></LocalizedContent>
  );
}
