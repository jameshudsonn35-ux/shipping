import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { invoices, shipments } from "@/db/schema";
import { ShipmentCard } from "@/components/shipment-card";
import { LocalizedText } from "@/components/localized-text";
import { Empty, Notice, PageHead, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatMoney, fromCents } from "@/lib/money";
import { outstandingCents } from "@/lib/services/payments";
import { searchShipments, statusCounts } from "@/lib/shipment-query";
import { GROUPS } from "@/lib/status";

export default async function DashboardPage() {
  const user = await requireUser();
  const [counts, recent, due] = await Promise.all([
    statusCounts(user.id),
    searchShipments({ userId: user.id }),
    db.select({ invoice: invoices, shipment: shipments }).from(invoices).innerJoin(shipments, eq(shipments.id, invoices.shipmentId)).where(and(eq(invoices.userId, user.id), inArray(invoices.status, ["open", "partially_paid"]))),
  ]);
  const cards: [string, number, string][] = [
    ["All shipments", counts.total, "/dashboard/shipments"],
    ["On the way", counts.active, "/dashboard/shipments?group=in_transit"],
    ["Delivered", counts.sum(GROUPS.delivered), "/dashboard/shipments?group=delivered"],
    ["Pending", counts.sum(GROUPS.pending), "/dashboard/shipments?group=pending"],
    ["Payments due", due.length, "/dashboard/payments"],
  ];
  return (
    <>
      <PageHead
        title={<LocalizedText text="Hello, {{name}}" values={{ name: user.firstName }} />}
        intro={counts.total ? <LocalizedText text="Here is where everything stands." /> : <LocalizedText text="Book your first shipment and it will appear here." />}
      ><Link href="/dashboard/book" className="btn btn-accent">Book a shipment</Link></PageHead>
      {!user.emailVerifiedAt && <div className="mb-6"><Notice tone="attention">Your email address is not confirmed yet. <Link href="/dashboard/profile" className="link">Confirm it in your profile</Link></Notice></div>}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-sand bg-sand sm:grid-cols-3 lg:grid-cols-5">
        {cards.map(([label, value, href], index) => <div key={label} className={`bg-white ${index === 4 ? "col-span-2 sm:col-span-1" : ""}`}><Link href={href} className="block h-full p-5 transition hover:bg-[#fbf7f0]"><dt className="text-sm text-muted-deep"><LocalizedText text={label} /></dt><dd className={`mt-1 font-display text-3xl font-bold ${index === 4 && value ? "text-burnt-deep" : ""}`}>{value}</dd></Link></div>)}
      </dl>
      {due.length > 0 && (
        <Panel title="Waiting for payment" className="mt-6" flush>
          <ul>{due.map(({ invoice, shipment }) => <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-sand p-5 last:border-0"><div><p className="font-semibold">{invoice.reason}</p><p className="text-sm text-muted"><LocalizedText text="Shipment {{reference}}" values={{ reference: shipment.trackingNumber ?? shipment.reference }} />{invoice.billTo === "recipient" && <>. <LocalizedText text="Billed to the recipient, but you can pay it too." /></>}</p></div><div className="flex items-center gap-5"><span className="font-display text-lg font-bold">{formatMoney(fromCents(outstandingCents(invoice)), invoice.currency)}</span><Link href={`/pay/${invoice.publicToken}`} className="btn btn-accent btn-sm">Pay now</Link></div></li>)}</ul>
        </Panel>
      )}
      <Panel title="Latest shipments" className="mt-6" flush action={<Link href="/dashboard/shipments" className="link">See all</Link>}>
        {recent.rows.length ? recent.rows.slice(0, 5).map(({ shipment, service }) => <ShipmentCard key={shipment.id} shipment={shipment} service={service} href={`/dashboard/shipments/${shipment.id}`} />) : <Empty title="No shipments yet" action={<Link href="/dashboard/book" className="btn btn-accent">Book a shipment</Link>}>It takes a few minutes, and you see the price before you confirm.</Empty>}
      </Panel>
    </>
  );
}
