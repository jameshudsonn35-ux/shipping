import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  deliveryProofs,
  invoiceItems,
  invoices,
  locations,
  pickupRequests,
  shipmentAssignments,
  shipmentEvents,
  shipmentPackages,
  shipments,
  shippingServices,
  users,
  type Party,
  type Shipment,
  type User,
} from "@/db/schema";
import { ActionError } from "@/lib/auth";
import { newReference, newTrackingNumber, randomToken } from "@/lib/crypto";
import { addBusinessDays, formatDate } from "@/lib/format";
import { fromCents, toCents } from "@/lib/money";
import { allowedTransitions, isException, statusDescription, statusLabel } from "@/lib/status";
import { getQuote, type PackageInput } from "./pricing";
import { audit, getSettings, type Actor, type Executor, type Tx } from "./platform";
import { notifyShipment } from "./notify";

export type BookingInput = {
  sender: Party;
  recipient: Party;
  deliveryInstructions: string;
  shareSenderContact: boolean;
  description: string;
  category: string;
  packagingType: string;
  specialHandling: string[];
  declaredValue: string;
  packages: PackageInput[];
  serviceSlug: string;
  addOns: string[];
  currency: string;
  handover: "pickup" | "dropoff";
  pickupDate?: string;
  pickupWindow?: string;
  dropoffLocationId?: string;
  expectedTotal?: string;
};

const OPEN_INVOICE = ["open", "partially_paid"];
export const isInternational = (shipment: Pick<Shipment, "originCountry" | "destinationCountry">) => shipment.originCountry !== shipment.destinationCountry;

async function lockShipment(tx: Tx, id: string): Promise<Shipment> {
  const [shipment] = await tx.select().from(shipments).where(eq(shipments.id, id)).for("update");
  if (!shipment) throw new ActionError("Shipment not found.");
  return shipment;
}

export async function blockingBalance(executor: Executor, shipmentId: string): Promise<number> {
  const rows = await executor
    .select()
    .from(invoices)
    .where(and(eq(invoices.shipmentId, shipmentId), eq(invoices.blocksDelivery, true), inArray(invoices.status, OPEN_INVOICE)));
  return rows.reduce((sum, row) => sum + Math.max(0, toCents(row.total) - toCents(row.amountPaid)), 0);
}

/* ── Booking ── */

export async function createBooking(input: BookingInput, owner: User, actor: Actor, options: { demo?: boolean } = {}) {
  // Prices are always recalculated here; the browser's figure is only used to detect a change.
  const quote = await getQuote({
    originCountry: input.sender.countryCode,
    destinationCountry: input.recipient.countryCode,
    category: input.category,
    declaredValue: input.declaredValue,
    currency: input.currency,
    packages: input.packages,
    serviceSlug: input.serviceSlug,
    addOns: input.addOns,
  });
  const option = quote.options[0];
  if (!option) throw new ActionError(quote.excluded[0]?.reason ?? "This service is not available for your shipment. Choose another one.");
  if (input.expectedTotal && input.expectedTotal !== option.total) {
    throw new ActionError("The price changed while you were booking. Go back to the service step to see the current price.");
  }
  if (input.handover === "pickup") {
    const earliest = new Date().toISOString().slice(0, 10);
    if (!input.pickupDate || !input.pickupWindow || (!options.demo && input.pickupDate <= earliest)) throw new ActionError("Choose a pickup date from tomorrow onwards and a time window.");
  } else {
    const [location] = await db.select().from(locations).where(and(eq(locations.id, input.dropoffLocationId || "00000000-0000-0000-0000-000000000000"), eq(locations.active, true)));
    if (!location || location.countryCode !== input.sender.countryCode) throw new ActionError("Choose a drop-off location in the origin country.");
  }

  const [service] = await db.select().from(shippingServices).where(eq(shippingServices.slug, option.slug));
  const onAccount = owner.billingTerms === "account";
  const dueDays = Number((await getSettings())["invoice.due_days"]) || 30;
  const taxTotal = option.pricing.lines.filter((line) => line.kind === "tax").reduce((sum, line) => sum + toCents(line.amount), 0);

  const created = await db.transaction(async (tx) => {
    const [shipment] = await tx
      .insert(shipments)
      .values({
        reference: newReference("SHP"),
        userId: owner.id,
        createdByStaffId: actor.id && actor.id !== owner.id ? actor.id : null,
        serviceId: service.id,
        sender: input.sender,
        recipient: input.recipient,
        originCountry: input.sender.countryCode,
        destinationCountry: input.recipient.countryCode,
        deliveryInstructions: input.deliveryInstructions,
        shareSenderContact: input.shareSenderContact,
        packageCategory: input.category,
        packagingType: input.packagingType,
        specialHandling: input.specialHandling.join(", "),
        declaredValue: fromCents(toCents(input.declaredValue || "0")),
        currency: input.currency,
        shippingTotal: option.total,
        exchangeRate: Number(option.pricing.exchangeRate).toFixed(8),
        pricing: option.pricing,
        actualWeightKg: option.pricing.actualKg,
        billableWeightKg: option.pricing.billableKg,
        handover: input.handover,
        dropoffLocationId: input.handover === "dropoff" ? input.dropoffLocationId : null,
        financialStatus: onAccount ? "on_account" : "unpaid",
        isDemo: options.demo ?? false,
      })
      .returning();
    await tx.insert(shipmentPackages).values(
      input.packages.map((item) => ({
        shipmentId: shipment.id,
        description: input.description,
        quantity: item.quantity,
        weightKg: item.weightKg.toFixed(2),
        lengthCm: item.lengthCm.toFixed(1),
        widthCm: item.widthCm.toFixed(1),
        heightCm: item.heightCm.toFixed(1),
      })),
    );
    if (input.handover === "pickup") {
      await tx.insert(pickupRequests).values({ shipmentId: shipment.id, pickupDate: input.pickupDate!, window: input.pickupWindow! });
    }
    const [invoice] = await tx
      .insert(invoices)
      .values({
        number: newReference("INV"),
        publicToken: randomToken(24),
        shipmentId: shipment.id,
        userId: owner.id,
        kind: "booking",
        reason: "Shipping charges",
        billTo: "sender",
        currency: input.currency,
        subtotal: fromCents(toCents(option.total) - taxTotal),
        taxTotal: fromCents(taxTotal),
        total: option.total,
        blocksDelivery: !onAccount,
        dueAt: onAccount ? new Date(Date.now() + dueDays * 86_400_000) : null,
      })
      .returning();
    await tx.insert(invoiceItems).values(option.pricing.lines.map((line) => ({ invoiceId: invoice.id, kind: line.kind, description: line.label, amount: line.amount })));
    await tx.insert(shipmentEvents).values({ shipmentId: shipment.id, status: "shipment_created", title: statusLabel("shipment_created"), description: "Booking received.", location: input.sender.city, createdBy: actor.id });
    await audit(tx, actor, "shipment.created", "shipment", shipment.id, `${shipment.reference}, ${option.total} ${input.currency}`);
    if (onAccount) await confirmBooking(tx, shipment.id, actor);
    return { shipment, invoice };
  });
  if (onAccount) await notifyShipment(created.shipment.id, "booking_confirmed");
  return created;
}

/** Issues the tracking number. Called only after verified payment or under approved account terms. */
export async function confirmBooking(tx: Tx, shipmentId: string, actor: Actor) {
  const shipment = await lockShipment(tx, shipmentId);
  if (shipment.status !== "shipment_created") return;
  const [service] = await tx.select().from(shippingServices).where(eq(shippingServices.id, shipment.serviceId));
  const [pickup] = await tx.select().from(pickupRequests).where(eq(pickupRequests.shipmentId, shipmentId));
  const start = pickup ? new Date(`${pickup.pickupDate}T00:00:00Z`) : new Date();
  const now = Date.now();
  await tx
    .update(shipments)
    .set({
      status: "awaiting_pickup",
      trackingNumber: shipment.trackingNumber ?? newTrackingNumber(),
      estimatedDelivery: service.maxDays ? addBusinessDays(start, service.maxDays) : null,
      updatedAt: new Date(),
    })
    .where(eq(shipments.id, shipmentId));
  await tx.insert(shipmentEvents).values([
    { shipmentId, status: "booking_confirmed", title: statusLabel("booking_confirmed"), description: "Tracking number issued.", occurredAt: new Date(now), createdBy: actor.id },
    {
      shipmentId,
      status: "awaiting_pickup",
      title: pickup ? statusLabel("awaiting_pickup") : "Awaiting drop-off",
      description: pickup ? `Pickup booked for ${formatDate(pickup.pickupDate)}, ${pickup.window}.` : "Bring the package to your chosen drop-off location.",
      location: shipment.sender.city,
      occurredAt: new Date(now + 1000),
      createdBy: actor.id,
    },
  ]);
  if (pickup) await tx.update(pickupRequests).set({ status: "scheduled" }).where(eq(pickupRequests.shipmentId, shipmentId));
  await audit(tx, actor, "shipment.confirmed", "shipment", shipmentId, shipment.reference);
}

/* ── Status workflow ── */

const TEMPLATE_BY_STATUS: Record<string, string> = {
  picked_up: "picked_up",
  departed_origin: "dispatched",
  in_transit: "in_transit",
  import_customs: "customs_required",
  customs_hold: "customs_required",
  out_for_delivery: "out_for_delivery",
  delivery_attempted: "delivery_attempted",
  delivered: "delivered",
  delayed: "status_update",
  address_issue: "status_update",
  delivery_rescheduled: "status_update",
  ready_for_collection: "status_update",
  return_to_sender: "status_update",
  cancelled: "status_update",
  under_investigation: "status_update",
};

export type StatusChange = {
  status: string;
  note?: string;
  locationId?: string;
  locationText?: string;
  occurredAt?: Date;
  source?: string;
  externalId?: string;
  proof?: { receivedBy: string; relationship: string; photoFileId?: string | null; signature?: string | null; location: string; courierId?: string | null };
};

export async function changeStatus(shipmentId: string, change: StatusChange, actor: Actor) {
  await db.transaction(async (tx) => {
    const shipment = await lockShipment(tx, shipmentId);
    const permitted = allowedTransitions(shipment.status, shipment.resumeStatus, isInternational(shipment));
    if (!permitted.includes(change.status)) {
      throw new ActionError(`A shipment that is “${statusLabel(shipment.status)}” cannot move to “${statusLabel(change.status)}”.`);
    }
    const balance = await blockingBalance(tx, shipmentId);
    const closing = ["cancelled", "return_to_sender", "under_investigation"].includes(change.status);
    if (balance > 0 && !closing && (shipment.status === "payment_required" || ["out_for_delivery", "ready_for_collection", "delivered"].includes(change.status))) {
      throw new ActionError("This shipment has an unpaid charge. It can continue once the payment is verified.");
    }
    if (change.status === "delivered") {
      const [existing] = await tx.select({ id: deliveryProofs.id }).from(deliveryProofs).where(eq(deliveryProofs.shipmentId, shipmentId));
      if (!change.proof && !existing) throw new ActionError("Record who received the package before marking it delivered.");
      if (change.proof) await tx.insert(deliveryProofs).values({ shipmentId, ...change.proof });
    }
    const [place] = change.locationId ? await tx.select().from(locations).where(eq(locations.id, change.locationId)) : [];
    const occurredAt = change.occurredAt ?? new Date();
    if (occurredAt.getTime() > Date.now() + 60_000) throw new ActionError("The event time cannot be in the future.");

    await tx.insert(shipmentEvents).values({
      shipmentId,
      status: change.status,
      title: statusLabel(change.status),
      description: change.note || statusDescription(change.status),
      location: place ? `${place.name}, ${place.city}` : (change.locationText ?? ""),
      lat: place?.lat,
      lng: place?.lng,
      source: change.source ?? "staff",
      externalId: change.externalId,
      createdBy: actor.id,
      occurredAt,
    });
    await tx
      .update(shipments)
      .set({
        status: change.status,
        resumeStatus: isException(change.status) ? (isException(shipment.status) ? shipment.resumeStatus : shipment.status) : null,
        deliveredAt: change.status === "delivered" ? occurredAt : shipment.deliveredAt,
        updatedAt: new Date(),
      })
      .where(eq(shipments.id, shipmentId));

    if (change.status === "picked_up") {
      await tx.update(pickupRequests).set({ status: "completed" }).where(eq(pickupRequests.shipmentId, shipmentId));
      await completeAssignments(tx, shipmentId, "pickup");
    }
    if (change.status === "delivered") await completeAssignments(tx, shipmentId, "delivery");
    if (change.status === "cancelled") {
      await tx.update(pickupRequests).set({ status: "cancelled" }).where(eq(pickupRequests.shipmentId, shipmentId));
      await tx.update(invoices).set({ status: "void" }).where(and(eq(invoices.shipmentId, shipmentId), eq(invoices.status, "open"), sql`${invoices.amountPaid} = 0`));
      await tx.update(shipmentAssignments).set({ status: "cancelled" }).where(and(eq(shipmentAssignments.shipmentId, shipmentId), eq(shipmentAssignments.status, "assigned")));
      await refreshFinancialStatus(tx, shipmentId);
    }
    await audit(tx, actor, "shipment.status", "shipment", shipmentId, `${shipment.status} → ${change.status}${change.note ? `: ${change.note}` : ""}`);
  });
  const template = TEMPLATE_BY_STATUS[change.status];
  if (template) await notifyShipment(shipmentId, template, { status: statusLabel(change.status), note: change.note || statusDescription(change.status) });
}

async function completeAssignments(tx: Tx, shipmentId: string, type: string) {
  await tx
    .update(shipmentAssignments)
    .set({ status: "completed", completedAt: new Date() })
    .where(and(eq(shipmentAssignments.shipmentId, shipmentId), eq(shipmentAssignments.type, type), eq(shipmentAssignments.status, "assigned")));
}

/** Adds an informational scan without changing the shipment's status. */
export async function addScan(shipmentId: string, scan: { title: string; note: string; locationId?: string; locationText?: string }, actor: Actor) {
  await db.transaction(async (tx) => {
    const shipment = await lockShipment(tx, shipmentId);
    const [place] = scan.locationId ? await tx.select().from(locations).where(eq(locations.id, scan.locationId)) : [];
    await tx.insert(shipmentEvents).values({
      shipmentId,
      status: shipment.status,
      title: scan.title,
      description: scan.note,
      location: place ? `${place.name}, ${place.city}` : (scan.locationText ?? ""),
      lat: place?.lat,
      lng: place?.lng,
      source: "staff",
      createdBy: actor.id,
    });
    await tx.update(shipments).set({ updatedAt: new Date() }).where(eq(shipments.id, shipmentId));
    await audit(tx, actor, "shipment.scan", "shipment", shipmentId, scan.title);
  });
}

/* ── Charges ── */

export async function refreshFinancialStatus(tx: Tx, shipmentId: string) {
  const rows = await tx.select().from(invoices).where(eq(invoices.shipmentId, shipmentId));
  const open = rows.filter((row) => OPEN_INVOICE.includes(row.status));
  const next = open.some((row) => row.blocksDelivery)
    ? rows.some((row) => row.kind === "booking" && row.status === "paid") || open.some((row) => row.kind === "charges")
      ? "payment_due"
      : "unpaid"
    : open.length
      ? "on_account"
      : rows.some((row) => row.status === "paid")
        ? "paid"
        : rows.some((row) => row.status === "refunded")
          ? "refunded"
          : "void";
  await tx.update(shipments).set({ financialStatus: next, updatedAt: new Date() }).where(eq(shipments.id, shipmentId));
}

export async function raiseCharge(
  shipmentId: string,
  charge: { reason: string; items: { kind: string; description: string; amount: string }[]; dueAt: Date | null; blocksDelivery: boolean; billTo: string },
  actor: Actor,
) {
  const items = charge.items.filter((item) => toCents(item.amount) > 0);
  if (!items.length) throw new ActionError("Enter at least one amount greater than zero.");
  const total = items.reduce((sum, item) => sum + toCents(item.amount), 0);
  const tax = items.filter((item) => item.kind === "tax" || item.kind === "duty").reduce((sum, item) => sum + toCents(item.amount), 0);
  const invoice = await db.transaction(async (tx) => {
    const shipment = await lockShipment(tx, shipmentId);
    if (["shipment_created", "cancelled", "delivered"].includes(shipment.status)) throw new ActionError("Charges can only be raised on a confirmed shipment that is still in progress.");
    const [row] = await tx
      .insert(invoices)
      .values({
        number: newReference("INV"),
        publicToken: randomToken(24),
        shipmentId,
        userId: shipment.userId,
        kind: "charges",
        reason: charge.reason,
        billTo: charge.billTo,
        currency: shipment.currency,
        subtotal: fromCents(total - tax),
        taxTotal: fromCents(tax),
        total: fromCents(total),
        blocksDelivery: charge.blocksDelivery,
        dueAt: charge.dueAt,
      })
      .returning();
    await tx.insert(invoiceItems).values(items.map((item) => ({ invoiceId: row.id, ...item, amount: fromCents(toCents(item.amount)) })));
    if (charge.blocksDelivery && shipment.status !== "payment_required") {
      await tx
        .update(shipments)
        .set({ status: "payment_required", resumeStatus: isException(shipment.status) ? shipment.resumeStatus : shipment.status })
        .where(eq(shipments.id, shipmentId));
      await tx.insert(shipmentEvents).values({ shipmentId, status: "payment_required", title: statusLabel("payment_required"), description: `${charge.reason}. Delivery continues once the payment is verified.`, source: "finance", createdBy: actor.id });
    }
    await refreshFinancialStatus(tx, shipmentId);
    await audit(tx, actor, "invoice.raised", "invoice", row.id, `${row.number}: ${row.total} ${row.currency}, ${charge.reason}`);
    return row;
  });
  await notifyShipment(shipmentId, "payment_required", { amount: `${invoice.total} ${invoice.currency}`, reason: charge.reason }, `/pay/${invoice.publicToken}`);
  return invoice;
}

/** Returns a shipment to its previous status when nothing else is holding it. */
export async function releaseIfClear(tx: Tx, shipmentId: string, actor: Actor, note: string) {
  const shipment = await lockShipment(tx, shipmentId);
  if (shipment.status !== "payment_required" || (await blockingBalance(tx, shipmentId)) > 0) return;
  const status = shipment.resumeStatus ?? "local_facility";
  await tx.update(shipments).set({ status, resumeStatus: null, updatedAt: new Date() }).where(eq(shipments.id, shipmentId));
  await tx.insert(shipmentEvents).values({ shipmentId, status, title: "Released for delivery", description: note, source: "finance", createdBy: actor.id });
}

export async function voidInvoice(invoiceId: string, reason: string, actor: Actor) {
  await db.transaction(async (tx) => {
    const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId)).for("update");
    if (!invoice || invoice.status !== "open" || toCents(invoice.amountPaid) > 0) throw new ActionError("Only unpaid open invoices can be voided.");
    if (invoice.kind === "booking") throw new ActionError("Cancel the shipment to void its booking invoice.");
    await tx.update(invoices).set({ status: "void" }).where(eq(invoices.id, invoiceId));
    await refreshFinancialStatus(tx, invoice.shipmentId);
    await releaseIfClear(tx, invoice.shipmentId, actor, "The charge was withdrawn.");
    await audit(tx, actor, "invoice.voided", "invoice", invoiceId, `${invoice.number}: ${reason}`);
  });
}

/* ── Assignments ── */

export async function assignCourier(shipmentId: string, courierId: string, type: "pickup" | "delivery", note: string, actor: Actor) {
  await db.transaction(async (tx) => {
    const shipment = await lockShipment(tx, shipmentId);
    if (["shipment_created", "delivered", "cancelled"].includes(shipment.status)) throw new ActionError("This shipment cannot be assigned right now.");
    if (type === "pickup" && shipment.status !== "awaiting_pickup") throw new ActionError("This package has already been collected.");
    const [courier] = await tx.select().from(users).where(and(eq(users.id, courierId), eq(users.role, "courier"), eq(users.status, "active")));
    if (!courier) throw new ActionError("Choose an active courier.");
    await tx
      .update(shipmentAssignments)
      .set({ status: "reassigned" })
      .where(and(eq(shipmentAssignments.shipmentId, shipmentId), eq(shipmentAssignments.type, type), eq(shipmentAssignments.status, "assigned")));
    await tx.insert(shipmentAssignments).values({ shipmentId, courierId, type, note });
    if (type === "pickup") await tx.update(pickupRequests).set({ status: "assigned" }).where(eq(pickupRequests.shipmentId, shipmentId));
    await audit(tx, actor, "shipment.assigned", "shipment", shipmentId, `${type} → ${courier.firstName} ${courier.lastName}`);
  });
}

/* ── Reads ── */

export async function shipmentDetail(where: { id: string } | { trackingNumber: string }) {
  const [row] = await db
    .select({ shipment: shipments, service: shippingServices })
    .from(shipments)
    .innerJoin(shippingServices, eq(shippingServices.id, shipments.serviceId))
    .where("id" in where ? eq(shipments.id, where.id) : eq(shipments.trackingNumber, where.trackingNumber));
  if (!row) return null;
  const shipmentId = row.shipment.id;
  const [packages, events, invoiceRows, [pickup], [proof]] = await Promise.all([
    db.select().from(shipmentPackages).where(eq(shipmentPackages.shipmentId, shipmentId)),
    db.select().from(shipmentEvents).where(eq(shipmentEvents.shipmentId, shipmentId)).orderBy(desc(shipmentEvents.occurredAt)),
    db.select().from(invoices).where(eq(invoices.shipmentId, shipmentId)).orderBy(desc(invoices.createdAt)),
    db.select().from(pickupRequests).where(eq(pickupRequests.shipmentId, shipmentId)),
    db.select().from(deliveryProofs).where(eq(deliveryProofs.shipmentId, shipmentId)).orderBy(desc(deliveryProofs.createdAt)).limit(1),
  ]);
  return { ...row, packages, events, invoices: invoiceRows, pickup: pickup ?? null, proof: proof ?? null };
}
export type ShipmentDetail = NonNullable<Awaited<ReturnType<typeof shipmentDetail>>>;
