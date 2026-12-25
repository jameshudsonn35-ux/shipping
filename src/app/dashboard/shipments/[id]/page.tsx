import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { files, payments } from "@/db/schema";
import { PaymentDue, ShipmentBody, ShipmentHeading } from "@/components/shipment-view";
import { PageHead, Panel, Status } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { shipmentDetail } from "@/lib/services/shipments";

export const metadata: Metadata = { title: "Shipment details" };

export default async function ShipmentPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const detail = await shipmentDetail({ id });
  if (!detail || detail.shipment.userId !== user.id) notFound();
  const [documents, received] = await Promise.all([
    db.select({ id: files.id, name: files.name }).from(files).where(and(eq(files.shipmentId, id), eq(files.kind, "document"))),
    db.select().from(payments).where(and(eq(payments.shipmentId, id), inArray(payments.status, ["paid", "partial", "refunded"]))).orderBy(desc(payments.createdAt)),
  ]);
  const { shipment } = detail;
  return (
    <>
      <PageHead title={<ShipmentHeading detail={detail} />} back={{ href: "/dashboard/shipments", label: "My shipments" }}>
        {shipment.trackingNumber && <><Link href={`/documents/label/${id}`} target="_blank" className="btn btn-ink">Print label</Link><Link href={`/track/${shipment.trackingNumber}`} className="btn btn-line">Public tracking page</Link></>}
        <Link href={`/dashboard/book?from=${id}`} className="btn btn-line">Book again</Link>
        <Link href={`/dashboard/support?shipment=${id}`} className="btn btn-line">Get help</Link>
      </PageHead>
      <div className="space-y-6">
        <PaymentDue detail={detail} />
        <ShipmentBody detail={detail} viewer="sender" documents={documents} />
        <Panel title="Invoices and receipts" flush>
          <table className="rtable">
            <thead><tr><th>Invoice</th><th>For</th><th>Issued</th><th>Total</th><th>Status</th><th>Documents</th></tr></thead>
            <tbody>{detail.invoices.map((invoice) => <tr key={invoice.id}><td data-label="Invoice" className="code">{invoice.number}</td><td data-label="For">{invoice.reason}</td><td data-label="Issued">{formatDate(invoice.createdAt)}</td><td data-label="Total" className="font-medium">{formatMoney(invoice.total, invoice.currency)}</td><td data-label="Status"><Status value={invoice.status} /></td><td data-label="Documents"><span className="flex flex-wrap justify-end gap-x-4 md:justify-start"><Link href={`/documents/invoice/${invoice.publicToken}`} target="_blank" className="link">Invoice</Link>{received.filter((payment) => payment.invoiceId === invoice.id).map((payment) => <Link key={payment.id} href={`/documents/receipt/${invoice.publicToken}?ref=${payment.reference}`} target="_blank" className="link">Receipt</Link>)}</span></td></tr>)}</tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}
