import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { invoices, payments, shipments, shippingServices } from "@/db/schema";
import { can, getUser } from "@/lib/auth";
import { actorOf, audit } from "@/lib/services/platform";

export const dynamic = "force-dynamic";

/** Neutralises spreadsheet formulas and escapes quotes. */
const cell = (value: unknown) => {
  const text = value instanceof Date ? value.toISOString() : String(value ?? "");
  return `"${(/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};

export async function GET(request: Request, { params }: { params: Promise<{ type: string }> }) {
  const user = await getUser();
  if (!user || !can(user, "reports.view")) return Response.json({ error: "Not found" }, { status: 404 });
  const { type } = await params;
  const query = new URL(request.url).searchParams;
  const valid = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
  const from = new Date(`${valid(query.get("from")) ?? "2000-01-01"}T00:00:00Z`);
  const to = new Date(`${valid(query.get("to")) ?? "2999-01-01"}T23:59:59Z`);
  let rows: Record<string, unknown>[];
  if (type === "payments") {
    rows = await db.select({ reference: payments.reference, created: payments.createdAt, verified: payments.verifiedAt, invoice: invoices.number, shipment: shipments.reference, method: payments.method, status: payments.status, currency: payments.currency, amount: payments.amount, received: payments.amountReceived, refunded: payments.amountRefunded, provider_reference: payments.gatewayReference, demonstration: shipments.isDemo }).from(payments).innerJoin(invoices, eq(invoices.id, payments.invoiceId)).innerJoin(shipments, eq(shipments.id, payments.shipmentId)).where(and(gte(payments.createdAt, from), lte(payments.createdAt, to))).orderBy(desc(payments.createdAt));
  } else if (type === "invoices") {
    rows = await db.select({ number: invoices.number, issued: invoices.createdAt, due: invoices.dueAt, shipment: shipments.reference, kind: invoices.kind, reason: invoices.reason, bill_to: invoices.billTo, status: invoices.status, currency: invoices.currency, subtotal: invoices.subtotal, tax: invoices.taxTotal, total: invoices.total, paid: invoices.amountPaid, demonstration: shipments.isDemo }).from(invoices).innerJoin(shipments, eq(shipments.id, invoices.shipmentId)).where(and(gte(invoices.createdAt, from), lte(invoices.createdAt, to))).orderBy(desc(invoices.createdAt));
  } else if (type === "shipments") {
    rows = await db.select({ reference: shipments.reference, tracking: shipments.trackingNumber, booked: shipments.createdAt, service: shippingServices.name, origin: shipments.originCountry, destination: shipments.destinationCountry, status: shipments.status, financial_status: shipments.financialStatus, billable_kg: shipments.billableWeightKg, currency: shipments.currency, shipping_total: shipments.shippingTotal, estimated_delivery: shipments.estimatedDelivery, delivered: shipments.deliveredAt, demonstration: shipments.isDemo }).from(shipments).innerJoin(shippingServices, eq(shippingServices.id, shipments.serviceId)).where(and(gte(shipments.createdAt, from), lte(shipments.createdAt, to))).orderBy(desc(shipments.createdAt));
  } else return Response.json({ error: "Not found" }, { status: 404 });
  await audit(db, actorOf(user), "report.exported", "report", type, `${rows.length} rows`);
  const header = rows.length ? Object.keys(rows[0]) : ["no_records"];
  const csv = [header.join(","), ...rows.map((row) => header.map((key) => cell(row[key])).join(","))].join("\r\n");
  return new Response(`\uFEFF${csv}`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${type}-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "private, no-store" } });
}
