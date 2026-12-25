import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import QRCode from "qrcode";
import { db } from "@/db";
import { invoiceItems, invoices, payments, shipments } from "@/db/schema";
import { Checkout } from "@/components/checkout";
import { LocalizedContent, LocalizedText } from "@/components/localized-text";
import { Notice, Status } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { formatMoney, fromCents } from "@/lib/money";
import { getSettings } from "@/lib/services/platform";
import { manualCryptoConfig, manualCryptoQuote, outstandingCents, paymentMethods, supportedCrypto } from "@/lib/services/payments";

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false }, referrer: "same-origin" };

export default async function PayPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [row] = await db.select({ invoice: invoices, shipment: shipments }).from(invoices).innerJoin(shipments, eq(shipments.id, invoices.shipmentId)).where(eq(invoices.publicToken, token));
  if (!row) notFound();
  const { invoice, shipment } = row;
  const [items, active, methods, settings, assets] = await Promise.all([
    db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, invoice.id)),
    db.select().from(payments).where(and(eq(payments.invoiceId, invoice.id), inArray(payments.status, ["awaiting_verification", "processing"]))),
    paymentMethods(invoice.currency), getSettings(), supportedCrypto(),
  ]);
  if (active.length) redirect(`/pay/${token}/result?ref=${active[0].reference}`);
  const checkoutMethods = shipment.isDemo ? { ...methods, card: false, crypto: false, crypto_manual: false } : methods;
  const due = outstandingCents(invoice);
  const manualConfig = checkoutMethods.crypto_manual ? manualCryptoConfig() : null;
  const cryptoAmount = manualConfig ? manualCryptoQuote(due, manualConfig) : null;
  const qrPayload = manualConfig && cryptoAmount ? manualConfig.qrPayload
    .replace(/\{\{address\}\}/g, encodeURIComponent(manualConfig.walletAddress))
    .replace(/\{\{amount\}\}/g, encodeURIComponent(cryptoAmount))
    .replace(/\{\{currency\}\}/g, encodeURIComponent(manualConfig.name)) : null;
  const manualCrypto = manualConfig && cryptoAmount && qrPayload ? {
    ...manualConfig,
    cryptoAmount,
    qrDataUrl: await QRCode.toDataURL(qrPayload, { width: 220, margin: 2, errorCorrectionLevel: "M" }),
  } : null;
  const trackHref = shipment.trackingNumber ? `/track/${shipment.trackingNumber}` : `/dashboard/shipments/${shipment.id}`;
  const label = { shipping: "Shipping", surcharge: "Surcharge", tax: "Tax", duty: "Duty", fee: "Fee" } as Record<string, string>;

  return (
    <LocalizedContent><div className="wrap max-w-5xl pt-10 pb-24 sm:pt-14">
      <Link href={trackHref} className="text-muted-deep underline underline-offset-4 hover:text-ink"><LocalizedText text="Back to the shipment" /></Link>
      <h1 className="mt-4 text-4xl font-bold sm:text-5xl"><LocalizedText text={due > 0 ? "Pay invoice" : "Nothing left to pay"} /></h1>
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="order-2 space-y-5 lg:order-1">
          {shipment.isDemo &&           <Notice><LocalizedText text="This is a demonstration shipment. Do not send real money for it." /></Notice>}
          {due > 0 ? (
            <Checkout
              token={token}
              amount={formatMoney(fromCents(due), invoice.currency)}
              methods={checkoutMethods}
              demo={shipment.isDemo}
              assets={assets}
              manualCrypto={manualCrypto}
              bank={{ name: settings["bank.name"], accountName: settings["bank.account_name"], accountNumber: settings["bank.account_number"], swift: settings["bank.swift"], reference: invoice.number }}
            />
          ) : (
            <Notice tone="done"><LocalizedText text="This invoice is" /> <Status value={invoice.status} />. <Link className="link" href={`/documents/invoice/${token}`}><LocalizedText text="View the invoice" /></Link></Notice>
          )}
        </div>
        <aside className="panel order-1 p-5 sm:p-6 lg:order-2 lg:sticky lg:top-24">
          <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">{invoice.reason}</h2><Status value={invoice.status} /></div>
          <dl className="mt-4 space-y-1 text-[15px]">
            <div className="flex justify-between gap-4"><dt className="text-muted">Invoice</dt><dd className="code">{invoice.number}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Shipment</dt><dd className="code">{shipment.trackingNumber ?? shipment.reference}</dd></div>
            {invoice.dueAt && <div className="flex justify-between gap-4"><dt className="text-muted">Pay by</dt><dd className="font-medium">{formatDate(invoice.dueAt)}</dd></div>}
          </dl>
          <ul className="mt-5 space-y-2.5 border-t border-sand pt-4">
            {items.map((item) => <li key={item.id} className="flex justify-between gap-4"><span>{item.description}<span className="block text-sm text-muted">{label[item.kind]}</span></span><span className="shrink-0 tabular-nums">{formatMoney(item.amount, invoice.currency)}</span></li>)}
          </ul>
          <dl className="mt-4 space-y-1.5 border-t border-sand pt-4">
            <div className="flex justify-between"><dt>Invoice total</dt><dd className="tabular-nums">{formatMoney(invoice.total, invoice.currency)}</dd></div>
            <div className="flex justify-between"><dt>Already paid</dt><dd className="tabular-nums">{formatMoney(invoice.amountPaid, invoice.currency)}</dd></div>
            <div className="flex justify-between pt-1 font-display text-xl font-bold"><dt>Left to pay</dt><dd className="tabular-nums">{formatMoney(fromCents(due), invoice.currency)}</dd></div>
          </dl>
          <Link href={`/documents/invoice/${token}`} className="link mt-4 inline-block text-[15px]">View the full invoice</Link>
        </aside>
      </div>
    </div>
  </LocalizedContent>);
}
