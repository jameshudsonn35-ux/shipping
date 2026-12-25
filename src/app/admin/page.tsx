import Link from "next/link";
import { and, count, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { countries, invoices, payments, shipments } from "@/db/schema";
import { BarChart, RankChart } from "@/components/charts";
import { Notice, PageHead, Panel } from "@/components/ui";
import { can, requireUser } from "@/lib/auth";
import { isoDay, METHOD_LABELS } from "@/lib/format";
import { convertCents, formatMoney, fromCents, toCents } from "@/lib/money";
import { getRates } from "@/lib/services/platform";
import { statusCounts } from "@/lib/shipment-query";
import { GROUPS } from "@/lib/status";

export default async function AdminOverview() {
  const user = await requireUser("/admin");
  const finance = can(user, "payments.view");
  const since = new Date(`${isoDay(-29)}T00:00:00Z`);
  const day = (column: typeof shipments.createdAt | typeof payments.verifiedAt) => sql<string>`to_char(${column} at time zone 'UTC', 'YYYY-MM-DD')`;
  const [counts, volume, destinations, [delivery], open, received, methods, failed, demo, rates] = await Promise.all([
    statusCounts(),
    db.select({ day: day(shipments.createdAt), total: count() }).from(shipments).where(gte(shipments.createdAt, since)).groupBy(sql`1`),
    db.select({ label: countries.name, value: count() }).from(shipments).innerJoin(countries, eq(countries.code, shipments.destinationCountry)).groupBy(countries.name).orderBy(desc(count())).limit(6),
    db.select({ total: count(), onTime: sql<number>`count(*) filter (where (${shipments.deliveredAt} at time zone 'UTC')::date <= ${shipments.estimatedDelivery})::int` }).from(shipments).where(and(eq(shipments.status, "delivered"), isNotNull(shipments.estimatedDelivery))),
    db.select({ currency: invoices.currency, total: sql<string>`sum(${invoices.total} - ${invoices.amountPaid})`, items: count() }).from(invoices).where(inArray(invoices.status, ["open", "partially_paid"])).groupBy(invoices.currency),
    db.select({ day: day(payments.verifiedAt), currency: payments.currency, total: sql<string>`sum(${payments.amountReceived} - ${payments.amountRefunded})` }).from(payments).where(isNotNull(payments.verifiedAt)).groupBy(sql`1`, payments.currency),
    db.select({ method: payments.method, value: count() }).from(payments).groupBy(payments.method).orderBy(desc(count())),
    db.$count(payments, inArray(payments.status, ["failed", "expired"])),
    db.$count(shipments, eq(shipments.isDemo, true)),
    getRates(),
  ]);
  const usd = (value: string, currency: string) => convertCents(toCents(value), rates.get(currency) ?? "1", "1");
  const days = Array.from({ length: 30 }, (_, index) => new Date(since.getTime() + index * 86_400_000).toISOString().slice(0, 10));
  const short = (value: string) => new Date(`${value}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const revenue = received.reduce((sum, row) => sum + usd(row.total, row.currency), 0);
  const outstanding = open.reduce((sum, row) => sum + usd(row.total, row.currency), 0);
  const money = (cents: number) => formatMoney(fromCents(cents), "USD");
  const cards: [string, string | number, string?][] = [
    ["All shipments", counts.total, "/admin/shipments"], ["Active", counts.active, "/admin/shipments"], ["Pending", counts.sum(GROUPS.pending), "/admin/shipments?group=pending"], ["Awaiting pickup", counts.sum(["awaiting_pickup"]), "/admin/pickups"],
    ["In transit", counts.sum(["departed_origin", "in_transit", "arrived_destination"]), "/admin/shipments?group=in_transit"], ["At customs", counts.sum(["export_customs", "import_customs", "customs_hold"]), "/admin/shipments?group=in_transit"], ["Payment due", counts.sum(["payment_required"]), "/admin/shipments?group=payment_required"], ["Delivered", counts.sum(["delivered"]), "/admin/shipments?group=delivered"],
  ];
  return (
    <>
      <PageHead title="Overview">{can(user, "shipments.manage") && <Link href="/admin/shipments/new" className="btn btn-accent">Create shipment</Link>}</PageHead>
      {demo > 0 && <div className="mb-6"><Notice>These figures include {demo} demonstration shipments. {can(user, "config.manage") && <Link href="/admin/system" className="link">Remove them</Link>}</Notice></div>}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-sand bg-sand sm:grid-cols-4">
        {cards.map(([label, value, href]) => <div key={label} className="bg-white"><Link href={href ?? "#"} className="block p-5 hover:bg-[#fbf7f0]"><dt className="text-sm text-muted-deep">{label}</dt><dd className="mt-1 font-display text-3xl font-bold">{value}</dd></Link></div>)}
      </dl>
      {finance && <dl className="mt-4 grid gap-4 sm:grid-cols-3">
        {[["Verified revenue", money(revenue)], ["Outstanding", money(outstanding)], ["Failed or expired payments", String(failed)]].map(([label, value]) => <div key={label} className="panel p-5"><dt className="text-sm text-muted-deep">{label}</dt><dd className="mt-1 font-display text-2xl font-bold">{value}</dd></div>)}
      </dl>}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel title="Bookings, last 30 days"><BarChart label="Bookings per day" data={days.map((value) => ({ label: short(value), value: volume.find((row) => row.day === value)?.total ?? 0 }))} /></Panel>
        {finance && <Panel title="Verified revenue, last 30 days"><BarChart label="Revenue per day" format={money} data={days.map((value) => ({ label: short(value), value: received.filter((row) => row.day === value).reduce((sum, row) => sum + usd(row.total, row.currency), 0) }))} /><p className="mt-3 text-sm text-muted">Shown in USD at current exchange rates.</p></Panel>}
        <Panel title="Top destinations"><RankChart data={destinations} empty="No shipments yet." /></Panel>
        <Panel title="Delivery performance">
          {delivery.total ? <><p className="font-display text-4xl font-bold">{Math.round((delivery.onTime / delivery.total) * 100)}%</p><p className="mt-1 text-muted-deep">{delivery.onTime} of {delivery.total} delivered on or before the estimated date.</p></> : <p className="text-muted-deep">No completed deliveries yet.</p>}
          {finance && <div className="mt-6 border-t border-sand pt-5"><h3 className="mb-3 font-bold">Payments by method</h3><RankChart data={methods.map((row) => ({ label: METHOD_LABELS[row.method] ?? row.method, value: row.value }))} empty="No payments yet." /></div>}
        </Panel>
      </div>
    </>
  );
}
