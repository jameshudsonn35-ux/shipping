import type { Metadata } from "next";
import Link from "next/link";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { invoices, payments } from "@/db/schema";
import { ShipmentFilters } from "@/components/shipment-filters";
import { LocalizedText } from "@/components/localized-text";
import { Empty, PageHead, Pagination, Panel, Status } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatDate, humanise } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { searchShipments, type ShipmentFilters as Filters } from "@/lib/shipment-query";

export const metadata: Metadata = { title: "Shipping history" };

export default async function HistoryPage({ searchParams }: { searchParams: Promise<Filters> }) {
  const [{ q, group, from, to, page }, user] = await Promise.all([searchParams, requireUser()]);
  const params = { q, group, from, to };
  const result = await searchShipments({ ...params, page, userId: user.id });
  const ids = result.rows.map((row) => row.shipment.id);
  const [bills, paid] = ids.length ? await Promise.all([db.select().from(invoices).where(inArray(invoices.shipmentId, ids)), db.select().from(payments).where(inArray(payments.shipmentId, ids))]) : [[], []];
  return (
    <>
      <PageHead title="Shipping history" intro="Every shipment on your account, with its cost and documents." />
      <Panel flush>
        <ShipmentFilters path="/dashboard/history" params={params} />
        {result.rows.length ? (
          <table className="rtable">
            <thead><tr><th>Shipment</th><th>Sender and recipient</th><th>Shipped</th><th>Delivered</th><th>Cost</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {result.rows.map(({ shipment, service }) => {
                const invoice = bills.find((item) => item.shipmentId === shipment.id && item.kind === "booking");
                const receipt = paid.find((item) => item.invoiceId === invoice?.id && ["paid", "partial"].includes(item.status));
                return (
                  <tr key={shipment.id}>
                    <td data-label="Shipment"><span><Link href={`/dashboard/shipments/${shipment.id}`} className="link code">{shipment.trackingNumber ?? shipment.reference}</Link><span className="block text-sm text-muted">{service}</span></span></td>
                    <td data-label="People"><span>{shipment.sender.fullName}, {shipment.sender.city}<span className="block text-muted-deep"><LocalizedText text="to {{name}}, {{city}}" values={{ name: shipment.recipient.fullName, city: shipment.recipient.city }} /></span></span></td>
                    <td data-label="Shipped">{formatDate(shipment.createdAt)}</td>
                    <td data-label="Delivered">{shipment.deliveredAt ? formatDate(shipment.deliveredAt) : "Not yet"}</td>
                    <td data-label="Cost"><span className="font-medium">{formatMoney(shipment.shippingTotal, shipment.currency)}<span className="block text-sm font-normal text-muted">{humanise(shipment.financialStatus)}</span></span></td>
                    <td data-label="Status"><Status value={shipment.status} /></td>
                    <td data-label="Actions"><span className="flex flex-wrap justify-end gap-x-3 gap-y-1 md:justify-start">{invoice && <Link className="link" target="_blank" href={`/documents/invoice/${invoice.publicToken}`}>Invoice</Link>}{invoice && receipt && <Link className="link" target="_blank" href={`/documents/receipt/${invoice.publicToken}?ref=${receipt.reference}`}>Receipt</Link>}<Link className="link" href={`/dashboard/book?from=${shipment.id}`}>Rebook</Link></span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : <Empty title="Nothing to show">Try other dates, or clear the filters.</Empty>}
        <Pagination page={result.page} pages={result.pages} params={params} path="/dashboard/history" />
      </Panel>
    </>
  );
}
