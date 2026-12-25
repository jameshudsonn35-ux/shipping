import type { Metadata } from "next";
import Link from "next/link";
import { ShipmentCard } from "@/components/shipment-card";
import { ShipmentFilters } from "@/components/shipment-filters";
import { Empty, PageHead, Pagination, Panel } from "@/components/ui";
import { can, requirePermission } from "@/lib/auth";
import { searchShipments, type ShipmentFilters as Filters } from "@/lib/shipment-query";

export const metadata: Metadata = { title: "Shipments" };

export default async function AdminShipments({ searchParams }: { searchParams: Promise<Filters> }) {
  const user = await requirePermission("shipments.view");
  const { q, group, from, to, page } = await searchParams;
  const params = { q, group, from, to };
  const result = await searchShipments({ ...params, page });
  return (
    <>
      <PageHead title="Shipments" intro={`${result.total} ${result.total === 1 ? "shipment" : "shipments"} found`}>{can(user, "shipments.manage") && <Link href="/admin/shipments/new" className="btn btn-accent">Create shipment</Link>}</PageHead>
      <Panel flush>
        <ShipmentFilters path="/admin/shipments" params={params} />
        {result.rows.map(({ shipment, service }) => <ShipmentCard key={shipment.id} shipment={shipment} service={service} href={`/admin/shipments/${shipment.id}`} />)}
        {!result.rows.length && <Empty title="Nothing matches these filters" action={<Link href="/admin/shipments" className="btn btn-line">Clear filters</Link>} />}
        <Pagination page={result.page} pages={result.pages} params={params} path="/admin/shipments" />
      </Panel>
    </>
  );
}
