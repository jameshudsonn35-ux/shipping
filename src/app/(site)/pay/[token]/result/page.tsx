import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { Check, Clock, X } from "lucide-react";
import { withdrawTransfer } from "@/app/actions/public";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActionForm, Submit } from "@/components/form";
import { Facts } from "@/components/ui";
import { LocalizedContent, LocalizedText } from "@/components/localized-text";
import { db } from "@/db";
import { invoices, payments, shipments } from "@/db/schema";
import { METHOD_LABELS } from "@/lib/format";
import { formatMoney, fromCents } from "@/lib/money";
import { outstandingCents, refreshPayment } from "@/lib/services/payments";

export const metadata: Metadata = { title: "Payment status", robots: { index: false, follow: false } };

export default async function ResultPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ref?: string; cancelled?: string }> }) {
  const [{ token }, { ref, cancelled }] = await Promise.all([params, searchParams]);
  const load = async () => (await db.select({ payment: payments, invoice: invoices, shipment: shipments }).from(payments).innerJoin(invoices, eq(invoices.id, payments.invoiceId)).innerJoin(shipments, eq(shipments.id, payments.shipmentId)).where(and(eq(invoices.publicToken, token), eq(payments.reference, ref ?? ""))))[0];
  let row = await load();
  if (!row) notFound();
  if (row.payment.status === "pending") {
    // The state comes from the provider, never from the fact that someone reached this page.
    await refreshPayment(row.payment);
    row = await load();
  }
  const { payment, invoice, shipment } = row;
  const track = shipment.trackingNumber ? `/track/${shipment.trackingNumber}` : `/dashboard/shipments/${shipment.id}`;
  const remaining = outstandingCents(invoice);
  const paid = payment.status === "paid" || payment.status === "partial";
  const stopped = ["failed", "expired"].includes(payment.status) || (payment.status === "pending" && cancelled);
  const Icon = paid ? Check : stopped ? X : Clock;
  const title = payment.status === "paid" ? "Payment received" : payment.status === "partial" ? "Part of the payment arrived" : payment.status === "refunded" ? "Payment refunded" : stopped ? (cancelled && payment.status === "pending" ? "Payment not completed" : "Payment could not be completed") : payment.status === "awaiting_verification" ? "Manual payment submitted" : "Waiting for confirmation";
  const facts: [string, ReactNode][] = [
    ["Payment reference", <span key="p" className="code">{payment.reference}</span>],
    [paid ? "Amount received" : "Amount", formatMoney(payment.amountReceived ?? payment.amount, payment.currency)],
    ["Method", METHOD_LABELS[payment.method]],
    ["Invoice", <span key="i" className="code">{invoice.number}</span>],
    [shipment.trackingNumber ? "Tracking number" : "Shipment", <span key="t" className="code">{shipment.trackingNumber ?? shipment.reference}</span>],
  ];
  if (payment.transactionId) facts.splice(3, 0, ["Blockchain transaction ID", <span key="tx" className="code break-all">{payment.transactionId}</span>]);

  return (
    <LocalizedContent><div className="wrap max-w-2xl pt-14 pb-24 sm:pt-20">
      {!paid && !stopped && payment.status !== "awaiting_verification" && payment.status !== "refunded" && <AutoRefresh seconds={8} />}
      <span className={`grid size-14 place-items-center rounded-full text-white ${paid ? "bg-moss" : stopped ? "bg-ink" : "bg-burnt"}`}><Icon className="size-7" strokeWidth={2.5} aria-hidden="true" /></span>
      <h1 className="mt-6 text-4xl font-bold sm:text-5xl"><LocalizedText text={title} /></h1>
      <p className="mt-3 text-lg text-muted-deep">
        {payment.status === "paid" ? <LocalizedText text="We verified your payment. Your receipt is ready." /> : payment.status === "partial" ? <LocalizedText text="{{amount}} is still due. Pay the rest to release the shipment." values={{ amount: formatMoney(fromCents(remaining), invoice.currency) }} /> : payment.status === "refunded" ? <LocalizedText text="The money was sent back." /> : stopped ? <><LocalizedText text={payment.failureReason ?? "You left the payment page before paying."} /> <LocalizedText text="Nothing further was charged. You can try again safely." /></> : payment.status === "awaiting_verification" ? <LocalizedText text={payment.provider === "manual_crypto" ? "Finance will verify your crypto transaction on the configured network. This submission does not automatically mark the invoice paid." : "Finance checks your transfer and proof against the bank statement. The shipment moves on once the payment is verified."} /> : <LocalizedText text="The payment provider has not confirmed this payment yet. This page updates by itself." />}
      </p>
      <div className="panel mt-8 p-5 sm:p-6">
        <Facts items={facts} />
      </div>
      {payment.proofFileId && <a className="link mt-4 inline-block" href={`/api/files/${payment.proofFileId}?token=${encodeURIComponent(token)}`} target="_blank" rel="noreferrer"><LocalizedText text="View the payment proof you submitted" /></a>}
      <div className="mt-6 flex flex-wrap gap-3">
        {(stopped || payment.status === "partial") && remaining > 0 && <Link href={`/pay/${token}`} className="btn btn-accent"><LocalizedText text={payment.status === "partial" ? "Pay the rest" : "Try again"} /></Link>}
        {paid && <Link href={`/documents/receipt/${token}?ref=${payment.reference}`} className="btn btn-ink"><LocalizedText text="Open receipt" /></Link>}
        <Link href={track} className="btn btn-line"><LocalizedText text={shipment.trackingNumber ? "Go to tracking" : "Go to the shipment"} /></Link>
      </div>
      {payment.status === "awaiting_verification" && (
        <ActionForm action={withdrawTransfer} className="mt-10 border-t border-ink/15 pt-6" confirm="Withdraw this transfer notice? Only do this if you have not sent the money.">
          <input type="hidden" name="token" value={token} /><input type="hidden" name="reference" value={payment.reference} />
          <p className="mb-3 text-muted-deep"><LocalizedText text="Have not sent it after all? Withdraw the notice to choose another method." /></p>
          <Submit className="btn btn-line btn-sm">Withdraw transfer notice</Submit>
        </ActionForm>
      )}
    </div></LocalizedContent>
  );
}
