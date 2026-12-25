import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { DocumentSheet } from "@/components/document";
import { Facts } from "@/components/ui";
import { db } from "@/db";
import { invoices, payments, shipments } from "@/db/schema";
import { formatDateTime, METHOD_LABELS } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const metadata = { title: "Receipt" };

export default async function ReceiptDocument({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ref?: string }> }) {
  const [{ token }, { ref = "" }] = await Promise.all([params, searchParams]);
  const [row] = await db.select({ payment: payments, invoice: invoices, shipment: shipments }).from(payments).innerJoin(invoices, eq(invoices.id, payments.invoiceId)).innerJoin(shipments, eq(shipments.id, payments.shipmentId))
    .where(and(eq(invoices.publicToken, token), eq(payments.reference, ref), inArray(payments.status, ["paid", "partial", "refunded"])));
  if (!row) notFound();
  const { payment, invoice, shipment } = row;
  return (
    <DocumentSheet title="Payment receipt" number={payment.reference} shipment={shipment} invoice={invoice}>
      <p className="border-y border-sand py-6 font-display text-4xl font-bold">{formatMoney(payment.amountReceived, payment.currency)}</p>
      <div className="mt-6"><Facts items={[
        ["Received", formatDateTime(payment.verifiedAt)], ["Method", METHOD_LABELS[payment.method]], ["Invoice", <span key="i" className="code">{invoice.number}</span>], ["For", invoice.reason],
        ["Shipment", <span key="s" className="code">{shipment.trackingNumber ?? shipment.reference}</span>], ["Provider reference", payment.gatewayReference ?? ""], ["Refunded", Number(payment.amountRefunded) > 0 ? formatMoney(payment.amountRefunded, payment.currency) : ""],
      ]} /></div>
    </DocumentSheet>
  );
}
