import { createHmac } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { invoices, payments, refunds, shipments, webhookEvents, type Invoice, type Payment } from "@/db/schema";
import { ActionError } from "@/lib/auth";
import { newReference, safeEqual } from "@/lib/crypto";
import { fromCents, toCents } from "@/lib/money";
import { audit, getSettings, SYSTEM, type Actor } from "./platform";
import { notifyShipment } from "./notify";
import { confirmBooking, refreshFinancialStatus, releaseIfClear } from "./shipments";

export const outstandingCents = (invoice: Pick<Invoice, "total" | "amountPaid" | "status">) =>
  ["open", "partially_paid"].includes(invoice.status) ? Math.max(0, toCents(invoice.total) - toCents(invoice.amountPaid)) : 0;

export const stripeConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
export const cryptoConfigured = () => Boolean(process.env.NOWPAYMENTS_API_KEY && process.env.NOWPAYMENTS_IPN_SECRET);

export type ManualCryptoConfig = {
  name: string;
  network: string;
  walletAddress: string;
  invoiceCurrency: string;
  rate: string;
  decimals: number;
  qrPayload: string;
};

export function manualCryptoConfig(): ManualCryptoConfig | null {
  const name = process.env.MANUAL_CRYPTO_NAME?.trim() ?? "";
  const network = process.env.MANUAL_CRYPTO_NETWORK?.trim() ?? "";
  const walletAddress = process.env.MANUAL_CRYPTO_WALLET_ADDRESS?.trim() ?? "";
  const invoiceCurrency = process.env.MANUAL_CRYPTO_INVOICE_CURRENCY?.trim().toUpperCase() ?? "";
  const rate = process.env.MANUAL_CRYPTO_PER_FIAT_UNIT?.trim() ?? "";
  const decimalsValue = process.env.MANUAL_CRYPTO_DECIMALS?.trim() ?? "8";
  const decimals = /^\d{1,2}$/.test(decimalsValue) ? Number(decimalsValue) : -1;
  if (
    !name || name.length > 80 || network.length > 80 || !walletAddress || walletAddress.length > 256 ||
    !/^[A-Z]{3}$/.test(invoiceCurrency) || !/^\d+(?:\.\d{1,18})?$/.test(rate) ||
    !Number.isFinite(Number(rate)) || Number(rate) <= 0 || Number(rate) > 1e12 ||
    decimals < 0 || decimals > 18
  ) return null;
  const qrPayload = process.env.MANUAL_CRYPTO_QR_PAYLOAD?.trim() || walletAddress;
  if (Buffer.byteLength(qrPayload, "utf8") > 2500) return null;
  return { name, network, walletAddress, invoiceCurrency, rate, decimals, qrPayload };
}

export function manualCryptoQuote(amountCents: number, config: ManualCryptoConfig) {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new ActionError("The configured cryptocurrency rate does not produce a valid payment amount.");
  const [wholeRate, fractionalRate = ""] = config.rate.split(".");
  const rateUnits = BigInt(`${wholeRate}${fractionalRate}`);
  const rateScale = BigInt(10) ** BigInt(fractionalRate.length);
  const cryptoScale = BigInt(10) ** BigInt(config.decimals);
  const numerator = BigInt(amountCents) * rateUnits * cryptoScale;
  const denominator = BigInt(100) * rateScale;
  const roundedUnits = (numerator + denominator / BigInt(2)) / denominator;
  const whole = roundedUnits / cryptoScale;
  const fractional = (roundedUnits % cryptoScale).toString().padStart(config.decimals, "0");
  if (whole.toString().length > 18 || (whole === BigInt(0) && roundedUnits === BigInt(0))) {
    throw new ActionError("The configured cryptocurrency rate does not produce a valid payment amount.");
  }
  return config.decimals ? `${whole}.${fractional}` : whole.toString();
}

export async function paymentMethods(invoiceCurrency?: string) {
  const settings = await getSettings();
  const manualCrypto = manualCryptoConfig();
  return {
    card: stripeConfigured(),
    crypto: cryptoConfigured(),
    crypto_manual: Boolean(manualCrypto && (!invoiceCurrency || invoiceCurrency === manualCrypto.invoiceCurrency)),
    bank_transfer: Boolean(settings["bank.name"] && settings["bank.account_number"]),
    bankIsPlaceholder: settings["bank.sandbox"].trim().toLowerCase() === "yes",
  };
}

/* ── Providers ── */

async function stripe(path: string, params: Record<string, string> | null, idempotencyKey?: string) {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: params ? "POST" : "GET",
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
    body: params ? new URLSearchParams(params) : undefined,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body?.error?.message ?? `Stripe returned ${response.status}`);
  return body;
}

const NOWPAYMENTS = () => process.env.NOWPAYMENTS_API_BASE || "https://api.nowpayments.io/v1";

/** Assets and networks enabled on the merchant account. */
export async function supportedCrypto(): Promise<string[]> {
  if (!cryptoConfigured()) return [];
  try {
    const response = await fetch(`${NOWPAYMENTS()}/merchant/coins`, { headers: { "x-api-key": process.env.NOWPAYMENTS_API_KEY! }, signal: AbortSignal.timeout(6_000), next: { revalidate: 3600 } });
    const body = await response.json();
    return Array.isArray(body.selectedCurrencies) ? body.selectedCurrencies.map((code: string) => code.toUpperCase()) : [];
  } catch {
    return [];
  }
}

/* ── Starting a payment ── */

export async function startPayment(token: string, method: "card" | "crypto" | "crypto_manual" | "bank_transfer", options: { origin: string; note?: string; userId?: string | null }) {
  const methods = await paymentMethods();
  if (!methods[method]) throw new ActionError("This payment method is not available at the moment. Choose another one.");
  const manualCrypto = method === "crypto_manual" ? manualCryptoConfig() : null;

  const prepared = await db.transaction(async (tx) => {
    const [invoice] = await tx.select().from(invoices).where(eq(invoices.publicToken, token)).for("update");
    if (!invoice) throw new ActionError("Invoice not found.");
    const due = outstandingCents(invoice);
    if (due <= 0) throw new ActionError("This invoice has nothing left to pay.");
    if (method === "crypto_manual" && (!manualCrypto || manualCrypto.invoiceCurrency !== invoice.currency)) {
      throw new ActionError("Manual cryptocurrency payment is not configured for this invoice currency.");
    }
    const [shipment] = await tx.select().from(shipments).where(eq(shipments.id, invoice.shipmentId));
    if (shipment.isDemo && method !== "bank_transfer") throw new ActionError("This is a demonstration shipment, so real card and crypto payments are switched off for it.");
    const active = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.invoiceId, invoice.id), inArray(payments.status, ["pending", "processing", "awaiting_verification"])))
      .orderBy(desc(payments.createdAt));
    if (active.some((payment) => payment.status !== "pending")) throw new ActionError("A payment for this invoice is already being verified. You will be notified once it is confirmed.");
    // Reuse a live checkout rather than opening a second one for the same balance.
    const reusable = active.find((payment) => payment.method === method && payment.checkoutUrl && toCents(payment.amount) === due && Date.now() - payment.createdAt.getTime() < 25 * 60_000);
    if (reusable) return { invoice, payment: reusable, reused: true };
    const [payment] = await tx
      .insert(payments)
      .values({
        reference: newReference("PAY"),
        invoiceId: invoice.id,
        shipmentId: invoice.shipmentId,
        userId: options.userId ?? invoice.userId,
        method,
        provider: method === "card" ? "stripe" : method === "crypto" ? "nowpayments" : method === "crypto_manual" ? "manual_crypto" : "bank",
        amount: fromCents(due),
        currency: invoice.currency,
        status: method === "bank_transfer" || method === "crypto_manual" ? "awaiting_verification" : "pending",
        payerNote: options.note ?? "",
        cryptoName: manualCrypto?.name ?? null,
        cryptoNetwork: manualCrypto?.network ?? null,
        cryptoWalletAddress: manualCrypto?.walletAddress ?? null,
        cryptoQuoteCurrency: manualCrypto?.invoiceCurrency ?? null,
        cryptoQuoteRate: manualCrypto?.rate ?? null,
        cryptoQuoteAmount: manualCrypto ? manualCryptoQuote(due, manualCrypto) : null,
      })
      .returning();
    await audit(tx, SYSTEM, "payment.started", "payment", payment.id, `${payment.reference}, ${method}, ${payment.amount} ${payment.currency}`);
    return { invoice, payment, reused: false };
  });

  const { invoice, payment, reused } = prepared;
  if (reused) return { payment, url: payment.checkoutUrl! };
  const resultUrl = `${options.origin}/pay/${invoice.publicToken}/result?ref=${payment.reference}`;
  if (method === "bank_transfer" || method === "crypto_manual") return { payment, url: resultUrl };

  try {
    let gatewayReference: string;
    let checkoutUrl: string;
    if (method === "card") {
      const session = await stripe(
        "checkout/sessions",
        {
          mode: "payment",
          "line_items[0][quantity]": "1",
          "line_items[0][price_data][currency]": payment.currency.toLowerCase(),
          "line_items[0][price_data][unit_amount]": String(toCents(payment.amount)),
          "line_items[0][price_data][product_data][name]": `Invoice ${invoice.number}`,
          client_reference_id: payment.reference,
          "metadata[payment_id]": payment.id,
          success_url: resultUrl,
          cancel_url: `${resultUrl}&cancelled=1`,
          expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
        },
        payment.reference,
      );
      gatewayReference = session.id;
      checkoutUrl = session.url;
    } else {
      const response = await fetch(`${NOWPAYMENTS()}/invoice`, {
        method: "POST",
        headers: { "x-api-key": process.env.NOWPAYMENTS_API_KEY!, "Content-Type": "application/json" },
        body: JSON.stringify({
          price_amount: Number(payment.amount),
          price_currency: payment.currency.toLowerCase(),
          order_id: payment.reference,
          order_description: `Invoice ${invoice.number}`,
          ipn_callback_url: `${options.origin}/api/webhooks/nowpayments`,
          success_url: resultUrl,
          cancel_url: `${resultUrl}&cancelled=1`,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const body = await response.json();
      if (!response.ok || !body.invoice_url) throw new Error(body?.message ?? `Provider returned ${response.status}`);
      gatewayReference = String(body.id);
      checkoutUrl = body.invoice_url;
    }
    await db.update(payments).set({ gatewayReference, checkoutUrl }).where(eq(payments.id, payment.id));
    return { payment, url: checkoutUrl };
  } catch (error) {
    await failPayment(payment.id, "failed", "The payment provider could not start the checkout.");
    console.error("checkout start failed", error);
    throw new ActionError("The payment provider could not start the checkout. Nothing was charged. Try again in a moment.");
  }
}

/* ── Settlement: the only place where money is recorded as received ── */

export async function settlePayment(paymentId: string, verified: { receivedCents: number; source: string; note?: string; actor?: Actor }) {
  const actor = verified.actor ?? SYSTEM;
  if (verified.receivedCents <= 0) throw new ActionError("The amount received must be greater than zero.");
  const outcome = await db.transaction(async (tx) => {
    const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!payment) throw new ActionError("Payment not found.");
    const previous = toCents(payment.amountReceived);
    const delta = verified.receivedCents - previous;
    // Repeated webhook for the same money: nothing to do.
    if (delta <= 0 || payment.status === "refunded") return null;
    const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, payment.invoiceId)).for("update");
    const complete = verified.receivedCents >= toCents(payment.amount);
    await tx
      .update(payments)
      .set({
        status: complete ? "paid" : "partial",
        amountReceived: fromCents(verified.receivedCents),
        verificationSource: verified.source,
        verificationNote: verified.note,
        verifiedBy: actor.id,
        verifiedAt: new Date(),
        failureReason: null,
      })
      .where(eq(payments.id, paymentId));
    const paid = toCents(invoice.amountPaid) + delta;
    const settled = paid >= toCents(invoice.total);
    await tx
      .update(invoices)
      .set({ amountPaid: fromCents(paid), status: settled ? "paid" : "partially_paid", paidAt: settled ? new Date() : null })
      .where(eq(invoices.id, invoice.id));
    await refreshFinancialStatus(tx, invoice.shipmentId);
    const [shipment] = await tx.select().from(shipments).where(eq(shipments.id, invoice.shipmentId));
    let confirmed = false;
    if (settled && invoice.kind === "booking" && shipment.status === "shipment_created") {
      await confirmBooking(tx, shipment.id, actor);
      confirmed = true;
    }
    if (settled) await releaseIfClear(tx, shipment.id, actor, "Payment verified. The shipment is moving again.");
    const over = paid - toCents(invoice.total);
    await audit(tx, actor, "payment.verified", "payment", paymentId, `${payment.reference}: ${fromCents(verified.receivedCents)} ${payment.currency} via ${verified.source}${over > 0 ? `; overpaid by ${fromCents(over)}, refund to review` : ""}${verified.note ? `; ${verified.note}` : ""}`);
    return { shipmentId: shipment.id, reference: payment.reference, amount: `${fromCents(delta)} ${payment.currency}`, confirmed, provider: payment.provider };
  });
  if (outcome) {
    const template = ["bank", "manual_crypto"].includes(outcome.provider) ? "payment_approved" : "payment_received";
    await notifyShipment(outcome.shipmentId, template, { amount: outcome.amount, payment: outcome.reference });
    if (outcome.confirmed) await notifyShipment(outcome.shipmentId, "booking_confirmed");
  }
}

export async function failPayment(paymentId: string, status: "failed" | "expired" | "processing", reason: string, actor: Actor = SYSTEM) {
  const [row] = await db
    .update(payments)
    .set({ status, failureReason: status === "processing" ? null : reason })
    .where(and(eq(payments.id, paymentId), inArray(payments.status, ["pending", "processing", "awaiting_verification"])))
    .returning({ shipmentId: payments.shipmentId, provider: payments.provider, reference: payments.reference, amount: payments.amount, currency: payments.currency });
  if (!row) return false;
  if (row && status !== "processing") await audit(db, actor, `payment.${status}`, "payment", paymentId, `${row.reference}: ${reason}`);
  if (row && status === "failed" && actor.id && ["bank", "manual_crypto"].includes(row.provider)) {
    await notifyShipment(row.shipmentId, "payment_declined", {
      amount: `${row.amount} ${row.currency}`,
      payment: row.reference,
      reason,
    });
  }
  return true;
}

/* ── Webhooks ── */

async function firstDelivery(provider: string, eventId: string, type: string) {
  const inserted = await db.insert(webhookEvents).values({ provider, eventId, type }).onConflictDoNothing().returning({ id: webhookEvents.id });
  return inserted[0]?.id ?? null;
}
const forget = (id: string) => db.delete(webhookEvents).where(eq(webhookEvents.id, id));

type StripeSession = { id: string; payment_status: string; status: string; amount_total: number; currency: string };

async function applyStripeSession(session: StripeSession) {
  const [payment] = await db.select().from(payments).where(and(eq(payments.provider, "stripe"), eq(payments.gatewayReference, session.id)));
  if (!payment) return;
  if (session.payment_status === "paid") {
    if (session.currency.toUpperCase() !== payment.currency) throw new Error("Currency mismatch on Stripe session");
    await settlePayment(payment.id, { receivedCents: session.amount_total, source: "stripe" });
  } else if (session.status === "expired") {
    await failPayment(payment.id, "expired", "The checkout session expired before payment.");
  }
}

export async function handleStripeWebhook(raw: string, header: string | null): Promise<boolean> {
  const parts = Object.fromEntries((header ?? "").split(",").map((part) => part.split("=") as [string, string]));
  const signatures = (header ?? "").split(",").filter((part) => part.startsWith("v1=")).map((part) => part.slice(3));
  if (!parts.t || Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;
  const expected = createHmac("sha256", process.env.STRIPE_WEBHOOK_SECRET!).update(`${parts.t}.${raw}`).digest("hex");
  if (!signatures.some((signature) => safeEqual(signature, expected))) return false;
  const event = JSON.parse(raw);
  const receipt = await firstDelivery("stripe", event.id, event.type);
  if (!receipt) return true;
  try {
    if (String(event.type).startsWith("checkout.session.")) {
      if (event.type === "checkout.session.async_payment_failed") {
        const [payment] = await db.select().from(payments).where(eq(payments.gatewayReference, event.data.object.id));
        if (payment) await failPayment(payment.id, "failed", "The bank declined the payment.");
      } else await applyStripeSession(event.data.object);
    }
  } catch (error) {
    await forget(receipt); // let the provider retry
    throw error;
  }
  return true;
}

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, item]) => [key, sortDeep(item)]));
  }
  return value;
}

export async function handleCryptoWebhook(raw: string, signature: string | null): Promise<boolean> {
  const body = JSON.parse(raw);
  const expected = createHmac("sha512", process.env.NOWPAYMENTS_IPN_SECRET!.trim()).update(JSON.stringify(sortDeep(body))).digest("hex");
  if (!signature || !safeEqual(signature, expected)) return false;
  const receipt = await firstDelivery("nowpayments", `${body.payment_id}:${body.payment_status}:${body.actually_paid ?? 0}`, String(body.payment_status));
  if (!receipt) return true;
  try {
    const [payment] = await db.select().from(payments).where(and(eq(payments.provider, "nowpayments"), eq(payments.reference, String(body.order_id))));
    if (!payment) return true;
    if (String(body.price_currency).toUpperCase() !== payment.currency) throw new Error("Currency mismatch on crypto payment");
    const paidRatio = Number(body.pay_amount) > 0 ? Number(body.actually_paid ?? 0) / Number(body.pay_amount) : 0;
    switch (body.payment_status) {
      case "finished":
        // Overpayments are recorded in full so finance can review a refund.
        await settlePayment(payment.id, { receivedCents: Math.round(toCents(payment.amount) * Math.max(1, paidRatio)), source: "nowpayments", note: `${body.actually_paid} ${String(body.pay_currency).toUpperCase()}` });
        break;
      case "partially_paid":
        if (paidRatio > 0) await settlePayment(payment.id, { receivedCents: Math.floor(toCents(payment.amount) * Math.min(paidRatio, 0.9999)), source: "nowpayments", note: `Underpaid: ${body.actually_paid} of ${body.pay_amount} ${String(body.pay_currency).toUpperCase()}` });
        break;
      case "confirming":
      case "confirmed":
      case "sending":
        await failPayment(payment.id, "processing", "");
        break;
      case "expired":
        await failPayment(payment.id, "expired", "The crypto invoice expired before payment arrived.");
        break;
      case "failed":
        await failPayment(payment.id, "failed", "The transaction failed on the network.");
        break;
    }
  } catch (error) {
    await forget(receipt);
    throw error;
  }
  return true;
}

/** Asks the provider directly, for a customer returning before the webhook lands. */
export async function refreshPayment(payment: Payment): Promise<void> {
  if (payment.provider !== "stripe" || payment.status !== "pending" || !payment.gatewayReference || !stripeConfigured()) return;
  try {
    await applyStripeSession(await stripe(`checkout/sessions/${payment.gatewayReference}`, null));
  } catch (error) {
    console.error("stripe refresh failed", error);
  }
}

/* ── Refunds ── */

export async function requestRefund(paymentId: string, amount: string, reason: string, actor: Actor) {
  return db.transaction(async (tx) => {
    const [payment] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
    if (!payment || !["paid", "partial"].includes(payment.status)) throw new ActionError("Only verified payments can be refunded.");
    const [{ reserved }] = await tx
      .select({ reserved: sql<string>`coalesce(sum(${refunds.amount}), 0)` })
      .from(refunds)
      .where(and(eq(refunds.paymentId, paymentId), inArray(refunds.status, ["requested", "completed"])));
    const available = toCents(payment.amountReceived) - toCents(reserved);
    const cents = toCents(amount);
    if (cents <= 0 || cents > available) throw new ActionError(`You can refund up to ${fromCents(available)} ${payment.currency}.`);
    const [refund] = await tx.insert(refunds).values({ reference: newReference("RFD"), paymentId, amount: fromCents(cents), currency: payment.currency, reason, requestedBy: actor.id }).returning();
    await audit(tx, actor, "refund.requested", "refund", refund.id, `${refund.reference}: ${refund.amount} ${refund.currency}, ${reason}`);
    return refund;
  });
}

export async function completeRefund(refundId: string, externalReference: string, actor: Actor) {
  const [row] = await db.select({ refund: refunds, payment: payments }).from(refunds).innerJoin(payments, eq(payments.id, refunds.paymentId)).where(eq(refunds.id, refundId));
  if (!row || row.refund.status !== "requested") throw new ActionError("This refund has already been handled.");
  let reference = externalReference.trim();
  if (row.payment.provider === "stripe") {
    try {
      const session = await stripe(`checkout/sessions/${row.payment.gatewayReference}`, null);
      const result = await stripe("refunds", { payment_intent: session.payment_intent, amount: String(toCents(row.refund.amount)) }, row.refund.reference);
      reference = result.id;
    } catch (error) {
      throw new ActionError(`Stripe did not accept the refund: ${error instanceof Error ? error.message : "unknown error"}`);
    }
  } else if (reference.length < 4) {
    throw new ActionError("Enter the bank or blockchain reference of the refund you sent.");
  }
  await db.transaction(async (tx) => {
    const [refund] = await tx.select().from(refunds).where(eq(refunds.id, refundId)).for("update");
    if (refund.status !== "requested") return;
    await tx.update(refunds).set({ status: "completed", externalReference: reference, completedBy: actor.id, completedAt: new Date() }).where(eq(refunds.id, refundId));
    const [payment] = await tx.select().from(payments).where(eq(payments.id, refund.paymentId)).for("update");
    const refunded = toCents(payment.amountRefunded) + toCents(refund.amount);
    const full = refunded >= toCents(payment.amountReceived);
    await tx.update(payments).set({ amountRefunded: fromCents(refunded), status: full ? "refunded" : payment.status }).where(eq(payments.id, payment.id));
    const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, payment.invoiceId)).for("update");
    const remaining = Math.max(0, toCents(invoice.amountPaid) - toCents(refund.amount));
    await tx.update(invoices).set({ amountPaid: fromCents(remaining), status: remaining === 0 ? "refunded" : invoice.status }).where(eq(invoices.id, invoice.id));
    await refreshFinancialStatus(tx, payment.shipmentId);
    await audit(tx, actor, "refund.completed", "refund", refundId, `${refund.reference}: ${reference}`);
  });
}
