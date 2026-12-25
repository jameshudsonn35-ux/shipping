import type { Metadata } from "next";
import Link from "next/link";
import { ShipmentCard } from "@/components/shipment-card";
import { ShipmentFilters } from "@/components/shipment-filters";
import { Empty, PageHead, Pagination, Panel } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { searchShipments, type ShipmentFilters as Filters } from "@/lib/shipment-query";

export const metadata: Metadata = { title: "My shipments" };

export default async function ShipmentsPage({ searchParams }: { searchParams: Promise<Filters> }) {
  const [{ q, group, from, to, page }, user] = await Promise.all([searchParams, requireUser()]);
  const params = { q, group, from, to };
  const result = await searchShipments({ ...params, page, userId: user.id });
  const filtered = Boolean(q || group || from || to);
  return (
    <>
      <PageHead title="My shipments"><Link href="/dashboard/book" className="btn btn-accent">Book a shipment</Link></PageHead>
      <Panel flush>
        <ShipmentFilters path="/dashboard/shipments" params={params} />
        {result.rows.map(({ shipment, service }) => <ShipmentCard key={shipment.id} shipment={shipment} service={service} href={`/dashboard/shipments/${shipment.id}`} />)}
        {!result.rows.length && <Empty title={filtered ? "Nothing matches these filters" : "No shipments yet"} action={filtered ? <Link href="/dashboard/shipments" className="btn btn-line">Clear filters</Link> : <Link href="/dashboard/book" className="btn btn-accent">Book a shipment</Link>} />}
        <Pagination page={result.page} pages={result.pages} params={params} path="/dashboard/shipments" />
      </Panel>
    </>
  );
}
