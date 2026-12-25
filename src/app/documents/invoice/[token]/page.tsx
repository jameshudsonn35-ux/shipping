import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { DocumentSheet } from "@/components/document";
import { Facts, Status } from "@/components/ui";
import { db } from "@/db";
import { invoiceItems, invoices, payments, shipments } from "@/db/schema";
import { formatDate, METHOD_LABELS } from "@/lib/format";
import { formatMoney, fromCents } from "@/lib/money";
import { outstandingCents } from "@/lib/services/payments";

export const metadata = { title: "Invoice" };

export default async function InvoiceDocument({ params }: { params: Promise<{ token: string }> }) {
  const [row] = await db.select({ invoice: invoices, shipment: shipments }).from(invoices).innerJoin(shipments, eq(shipments.id, invoices.shipmentId)).where(eq(invoices.publicToken, (await params).token));
  if (!row) notFound();
  const { invoice, shipment } = row;
  const [items, paid] = await Promise.all([db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, invoice.id)), db.select().from(payments).where(and(eq(payments.invoiceId, invoice.id), inArray(payments.status, ["paid", "partial", "refunded"])))]);
  const line = "flex justify-between gap-6 py-1";
  return (
    <DocumentSheet title="Invoice" number={invoice.number} shipment={shipment} invoice={invoice}>
      <Facts columns={4} items={[["Issued", formatDate(invoice.createdAt)], ["Due", invoice.dueAt ? formatDate(invoice.dueAt) : "On receipt"], ["Shipment", <span key="s" className="code">{shipment.trackingNumber ?? shipment.reference}</span>], ["Status", <Status key="x" value={invoice.status} />]]} />
      <table className="mt-8 w-full text-left">
        <thead><tr className="border-b border-ink text-sm text-muted-deep"><th className="py-2 font-medium">{invoice.reason}</th><th className="py-2 text-right font-medium">Amount</th></tr></thead>
        <tbody>{items.map((item) => <tr key={item.id} className="border-b border-sand"><td className="py-3">{item.description}</td><td className="py-3 text-right tabular-nums">{formatMoney(item.amount, invoice.currency)}</td></tr>)}</tbody>
      </table>
      <dl className="mt-5 ml-auto max-w-sm">
        <div className={line}><dt>Subtotal</dt><dd className="tabular-nums">{formatMoney(invoice.subtotal, invoice.currency)}</dd></div>
        <div className={line}><dt>Taxes and duties</dt><dd className="tabular-nums">{formatMoney(invoice.taxTotal, invoice.currency)}</dd></div>
        <div className={`${line} border-t border-ink font-bold`}><dt>Total</dt><dd className="tabular-nums">{formatMoney(invoice.total, invoice.currency)}</dd></div>
        <div className={line}><dt>Paid</dt><dd className="tabular-nums">{formatMoney(invoice.amountPaid, invoice.currency)}</dd></div>
        <div className={`${line} font-display text-lg font-bold`}><dt>Balance due</dt><dd className="tabular-nums">{formatMoney(fromCents(outstandingCents(invoice)), invoice.currency)}</dd></div>
      </dl>
      {paid.length > 0 && <div className="mt-8 text-[15px]"><h2 className="font-bold">Payments</h2>{paid.map((payment) => <p key={payment.id} className="mt-1 text-muted-deep">{formatDate(payment.verifiedAt)}: {formatMoney(payment.amountReceived, payment.currency)}, {METHOD_LABELS[payment.method].toLowerCase()}, {payment.reference}</p>)}</div>}
      {Number(shipment.exchangeRate) !== 1 && invoice.kind === "booking" && <p className="mt-6 text-sm text-muted-deep">Priced in {shipment.pricing.baseCurrency} and converted at {Number(shipment.exchangeRate)} on {formatDate(shipment.pricing.quotedAt)}.</p>}
    </DocumentSheet>
  );
}
