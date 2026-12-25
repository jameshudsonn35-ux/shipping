import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import { askRefund, finishRefund, reconcile } from "@/app/actions/staff";
import { ActionForm, Input, Submit } from "@/components/form";
import { PaymentReview } from "@/components/admin/payment-review";
import { Empty, PageHead, Pagination, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { invoices, payments, refunds, shipments } from "@/db/schema";
import { can, requirePermission } from "@/lib/auth";
import { formatDate, formatDateTime, METHOD_LABELS } from "@/lib/format";
import { formatMoney, fromCents } from "@/lib/money";
import { outstandingCents } from "@/lib/services/payments";

export const metadata: Metadata = { title: "Payments and refunds" };
const SIZE = 15;
const VIEWS: Record<string, [string, string[] | null]> = { all: ["All", null], paid: ["Verified", ["paid", "partial"]], open: ["In progress", ["pending", "processing", "awaiting_verification"]], failed: ["Failed", ["failed", "expired"]], refunded: ["Refunded", ["refunded"]] };

export default async function AdminPayments({ searchParams }: { searchParams: Promise<{ view?: string; page?: string }> }) {
  const [query, user] = await Promise.all([searchParams, requirePermission("payments.view")]);
  const verify = can(user, "payments.verify");
  const view = query.view && Object.hasOwn(VIEWS, query.view) ? query.view : "all";
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const statuses = VIEWS[view][1];
  const where: SQL | undefined = statuses ? inArray(payments.status, statuses) : undefined;
  const select = () => db.select({ payment: payments, invoice: invoices, shipment: shipments }).from(payments).innerJoin(invoices, eq(invoices.id, payments.invoiceId)).innerJoin(shipments, eq(shipments.id, payments.shipmentId));
  const [waiting, rows, total, refundRows, due] = await Promise.all([
    select().where(and(eq(payments.status, "awaiting_verification"), inArray(payments.provider, ["bank", "manual_crypto"]))).orderBy(asc(payments.createdAt)),
    select().where(where).orderBy(desc(payments.createdAt)).limit(SIZE).offset((page - 1) * SIZE),
    db.$count(payments, where),
    db.select({ refund: refunds, payment: payments }).from(refunds).innerJoin(payments, eq(payments.id, refunds.paymentId)).orderBy(desc(refunds.createdAt)).limit(20),
    db.select({ invoice: invoices, shipment: shipments }).from(invoices).innerJoin(shipments, eq(shipments.id, invoices.shipmentId)).where(inArray(invoices.status, ["open", "partially_paid"])).orderBy(asc(invoices.createdAt)).limit(50),
  ]);
  return (
    <>
      <PageHead title="Payments and refunds" intro="Automatic payments are confirmed by their provider. Bank transfers and manual crypto payments require finance review.">{verify && <ActionForm action={reconcile} className="flex flex-col items-end gap-2"><Submit className="btn btn-line">Reconcile balances</Submit></ActionForm>}</PageHead>
      <div className="space-y-6">
        <Panel title={`Manual payments to review (${waiting.length})`} flush>
          {waiting.length ? <ul>{waiting.map(({ payment, invoice, shipment }) => (
            <li key={payment.id} className="grid gap-5 border-b border-sand p-5 last:border-0 lg:grid-cols-[1fr_1.4fr]">
              <div><p className="font-display text-xl font-bold">{formatMoney(payment.amount, payment.currency)}</p><p>{payment.provider === "bank" ? "Bank transfer" : `Manual ${payment.cryptoName ?? "cryptocurrency"} payment`}{payment.cryptoNetwork ? ` · ${payment.cryptoNetwork}` : ""}</p><p className="text-sm text-muted-deep">Invoice <span className="code">{invoice.number}</span>. Reported {formatDateTime(payment.createdAt)}. <Link className="link" href={`/admin/shipments/${shipment.id}`}>{shipment.trackingNumber ?? shipment.reference}</Link></p></div>
              {verify && <PaymentReview payment={{
                id: payment.id,
                provider: payment.provider === "bank" ? "bank" : "manual_crypto",
                amount: payment.amount,
                currency: payment.currency,
                payerNote: payment.payerNote,
                transactionId: payment.transactionId,
                proofFileId: payment.proofFileId,
                cryptoName: payment.cryptoName,
                cryptoNetwork: payment.cryptoNetwork,
                cryptoQuoteAmount: payment.cryptoQuoteAmount,
                cryptoQuoteCurrency: payment.cryptoQuoteCurrency,
                cryptoQuoteRate: payment.cryptoQuoteRate,
              }} />}
            </li>
          ))}</ul> : <Empty title="Nothing to verify" />}
        </Panel>
        <Panel title="Transactions" flush action={<ul className="flex flex-wrap gap-1.5">{Object.entries(VIEWS).map(([key, [label]]) => <li key={key}><Link href={`/admin/payments?view=${key}`} aria-current={view === key ? "true" : undefined} className={`inline-flex min-h-9 items-center rounded-control px-3 text-sm font-medium ${view === key ? "bg-ink text-cream" : "bg-cream hover:bg-sand"}`}>{label}</Link></li>)}</ul>}>
          {rows.length ? <table className="rtable"><thead><tr><th>Payment</th><th>Shipment</th><th>Method</th><th>Amount</th><th>Verified by</th><th>Status</th><th></th></tr></thead><tbody>{rows.map(({ payment, shipment }) => (
            <tr key={payment.id}>
              <td data-label="Payment"><span><span className="code">{payment.reference}</span><span className="block text-sm text-muted">{formatDate(payment.createdAt)}</span></span></td>
              <td data-label="Shipment"><Link className="link" href={`/admin/shipments/${shipment.id}`}>{shipment.trackingNumber ?? shipment.reference}</Link></td>
              <td data-label="Method">{METHOD_LABELS[payment.method]}</td>
              <td data-label="Amount"><span className="font-medium">{formatMoney(payment.amountReceived ?? payment.amount, payment.currency)}{Number(payment.amountRefunded) > 0 && <span className="block text-sm font-normal text-muted">{formatMoney(payment.amountRefunded, payment.currency)} refunded</span>}</span></td>
              <td data-label="Verified by"><span className="text-[15px]">{payment.verificationSource ?? payment.failureReason ?? "Not verified"}{payment.verificationNote && <span className="block text-sm text-muted">{payment.verificationNote}</span>}</span></td>
              <td data-label="Status"><Status value={payment.status} /></td>
              <td data-label="">{verify && ["paid", "partial"].includes(payment.status) && <details className="text-left"><summary className="link">Refund</summary><ActionForm action={askRefund} className="mt-3 w-56 space-y-3"><input type="hidden" name="paymentId" value={payment.id} /><Input label={`Amount (${payment.currency})`} name="amount" inputMode="decimal" /><Input label="Reason" name="reason" /><Submit className="btn btn-ink btn-sm">Request refund</Submit></ActionForm></details>}</td>
            </tr>
          ))}</tbody></table> : <Empty title="No payments here" />}
          <Pagination page={page} pages={Math.ceil(total / SIZE)} params={{ view }} path="/admin/payments" />
        </Panel>
        <Panel title="Refunds" flush>
          {refundRows.length ? <ul>{refundRows.map(({ refund, payment }) => (
            <li key={refund.id} className="flex flex-wrap items-start justify-between gap-5 border-b border-sand p-5 last:border-0">
              <div><p className="font-semibold">{formatMoney(refund.amount, refund.currency)} <span className="code font-normal">{refund.reference}</span></p><p className="text-muted-deep">{refund.reason}. For {payment.reference}, {METHOD_LABELS[payment.method].toLowerCase()}{refund.externalReference && `. Reference ${refund.externalReference}`}</p></div>
              {refund.status === "requested" && verify ? <ActionForm action={finishRefund} className="flex flex-wrap items-end gap-3" confirm={payment.provider === "stripe" ? "Send this refund through Stripe now?" : "Confirm this refund decision?"}><input type="hidden" name="refundId" value={refund.id} />{payment.provider !== "stripe" && <Input label="Reference of the refund you sent" name="externalReference" />}<Submit name="decision" value="complete" className="btn btn-ink">{payment.provider === "stripe" ? "Refund through Stripe" : "Record refund"}</Submit><Submit name="decision" value="reject" className="btn btn-line">Reject</Submit></ActionForm> : <Status value={refund.status} />}
            </li>
          ))}</ul> : <Empty title="No refunds" />}
        </Panel>
        <Panel title="Outstanding invoices" flush>
          {due.length ? <table className="rtable"><thead><tr><th>Invoice</th><th>For</th><th>Shipment</th><th>Billed to</th><th>Due</th><th>Left to pay</th></tr></thead><tbody>{due.map(({ invoice, shipment }) => <tr key={invoice.id}><td data-label="Invoice"><Link className="link code" target="_blank" href={`/documents/invoice/${invoice.publicToken}`}>{invoice.number}</Link></td><td data-label="For">{invoice.reason}</td><td data-label="Shipment"><Link className="link" href={`/admin/shipments/${shipment.id}`}>{shipment.trackingNumber ?? shipment.reference}</Link></td><td data-label="Billed to">{invoice.billTo === "recipient" ? shipment.recipient.fullName : shipment.sender.fullName}</td><td data-label="Due">{invoice.dueAt ? <>{formatDate(invoice.dueAt)}{invoice.dueAt < new Date() && <strong className="text-burnt-deep"> overdue</strong>}</> : "On receipt"}</td><td data-label="Left to pay" className="font-medium">{formatMoney(fromCents(outstandingCents(invoice)), invoice.currency)}</td></tr>)}</tbody></table> : <Empty title="Nothing outstanding" />}
        </Panel>
      </div>
    </>
  );
}
