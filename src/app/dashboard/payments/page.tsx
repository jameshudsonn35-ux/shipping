import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { invoices, payments, shipments } from "@/db/schema";
import { Empty, PageHead, Pagination, Panel, Status } from "@/components/ui";
import { LocalizedText } from "@/components/localized-text";
import { requireUser } from "@/lib/auth";
import { formatDate, METHOD_LABELS } from "@/lib/format";
import { formatMoney, fromCents } from "@/lib/money";
import { outstandingCents } from "@/lib/services/payments";

export const metadata: Metadata = { title: "Payments and invoices" };
const SIZE = 15;

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const [query, user] = await Promise.all([searchParams, requireUser()]);
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const [bills, transactions, total] = await Promise.all([
    db.select({ invoice: invoices, shipment: shipments }).from(invoices).innerJoin(shipments, eq(shipments.id, invoices.shipmentId)).where(eq(invoices.userId, user.id)).orderBy(desc(invoices.createdAt)).limit(50),
    db.select({ payment: payments, invoice: invoices, shipment: shipments }).from(payments).innerJoin(invoices, eq(invoices.id, payments.invoiceId)).innerJoin(shipments, eq(shipments.id, payments.shipmentId)).where(eq(invoices.userId, user.id)).orderBy(desc(payments.createdAt)).limit(SIZE).offset((page - 1) * SIZE),
    db.$count(payments, eq(payments.userId, user.id)),
  ]);
  return (
    <>
      <PageHead title="Payments and invoices" />
      <div className="space-y-6">
        <Panel title="Invoices" flush>
          {bills.length ? (
            <table className="rtable">
              <thead><tr><th>Invoice</th><th>For</th><th>Shipment</th><th>Taxes</th><th>Total</th><th>Status</th><th></th></tr></thead>
              <tbody>{bills.map(({ invoice, shipment }) => <tr key={invoice.id}><td data-label="Invoice"><span><Link className="link code" target="_blank" href={`/documents/invoice/${invoice.publicToken}`}>{invoice.number}</Link><span className="block text-sm text-muted">{formatDate(invoice.createdAt)}</span></span></td><td data-label="For">{invoice.reason}</td><td data-label="Shipment"><Link className="link" href={`/dashboard/shipments/${shipment.id}`}>{shipment.trackingNumber ?? shipment.reference}</Link></td><td data-label="Taxes">{formatMoney(invoice.taxTotal, invoice.currency)}</td><td data-label="Total" className="font-medium">{formatMoney(invoice.total, invoice.currency)}</td><td data-label="Status"><Status value={invoice.status} /></td><td data-label="">{outstandingCents(invoice) > 0 && <Link href={`/pay/${invoice.publicToken}`} className="btn btn-accent btn-sm"><LocalizedText text="Pay {{amount}}" values={{ amount: formatMoney(fromCents(outstandingCents(invoice)), invoice.currency) }} /></Link>}</td></tr>)}</tbody>
            </table>
          ) : <Empty title="No invoices yet" />}
        </Panel>
        <Panel title="Transactions" flush>
          {transactions.length ? (
            <table className="rtable">
              <thead><tr><th>Reference</th><th>Date</th><th>Shipment</th><th>Method</th><th>Amount</th><th>Refunded</th><th>Status</th><th></th></tr></thead>
              <tbody>{transactions.map(({ payment, invoice, shipment }) => <tr key={payment.id}><td data-label="Reference" className="code">{payment.reference}</td><td data-label="Date">{formatDate(payment.createdAt)}</td><td data-label="Shipment">{shipment.trackingNumber ?? shipment.reference}</td><td data-label="Method">{METHOD_LABELS[payment.method]}</td><td data-label="Amount" className="font-medium">{formatMoney(payment.amountReceived ?? payment.amount, payment.currency)}</td><td data-label="Refunded">{Number(payment.amountRefunded) > 0 ? formatMoney(payment.amountRefunded, payment.currency) : "None"}</td><td data-label="Status"><Status value={payment.status} /></td><td data-label="">{["paid", "partial", "refunded"].includes(payment.status) && <Link className="link" target="_blank" href={`/documents/receipt/${invoice.publicToken}?ref=${payment.reference}`}>Receipt</Link>}</td></tr>)}</tbody>
            </table>
          ) : <Empty title="No payments yet" />}
          <Pagination page={page} pages={Math.ceil(total / SIZE)} params={{}} path="/dashboard/payments" />
        </Panel>
      </div>
    </>
  );
}
