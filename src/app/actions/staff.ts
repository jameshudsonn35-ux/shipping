"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  carrierShipments, deliveryRequests, invoices, payments, refunds, roles, sessions, settings, shipments, slides, supportTickets, ticketMessages, users, type Party,
} from "@/db/schema";
import { amount, checkbox, email, formObject, handle, id, optionalText, password, phone, text, type ActionState } from "@/lib/action";
import { ActionError, authorize, PERMISSIONS } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { formatDate } from "@/lib/format";
import { fromCents, toCents } from "@/lib/money";
import { RESOURCES } from "@/lib/resources";
import { STATUS_KEYS } from "@/lib/status";
import { checkCarrier, linkCarrier, syncShipment } from "@/lib/services/carriers";
import { notifyUser, processQueue } from "@/lib/services/notify";
import { completeRefund, failPayment, requestRefund, settlePayment } from "@/lib/services/payments";
import { actorOf, audit, SETTING_FIELDS, storeFile } from "@/lib/services/platform";
import { addScan, assignCourier, changeStatus, raiseCharge, voidInvoice } from "@/lib/services/shipments";

/* ── Shipments ── */

export async function updateStatus(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("shipments.manage");
    const input = z
      .object({ shipmentId: id, status: z.enum(["scan", ...STATUS_KEYS] as [string, ...string[]], "Choose a status."), locationId: z.union([z.literal(""), z.uuid()]).default(""), locationText: optionalText(120), note: optionalText(500), occurredAt: z.string().default(""), receivedBy: optionalText(120) })
      .parse(formObject(form));
    if (input.status === "scan") {
      if (!input.note) return { ok: false, errors: { note: "Describe the update." } };
      await addScan(input.shipmentId, { title: "Shipment update", note: input.note, locationId: input.locationId || undefined, locationText: input.locationText }, actorOf(user));
      return { ok: true, message: "Tracking event added." };
    }
    if (input.status === "delivered" && !input.receivedBy) return { ok: false, errors: { receivedBy: "Enter who received the package." } };
    await changeStatus(
      input.shipmentId,
      {
        status: input.status,
        note: input.note,
        locationId: input.locationId || undefined,
        locationText: input.locationText,
        occurredAt: input.occurredAt ? new Date(`${input.occurredAt}Z`) : undefined,
        proof: input.status === "delivered" ? { receivedBy: input.receivedBy, relationship: "recipient", location: input.locationText } : undefined,
      },
      actorOf(user),
    );
    return { ok: true, message: "Shipment updated." };
  });
}

export async function editShipment(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("shipments.manage");
    const input = z
      .object({ shipmentId: id, fullName: text("a name", 120), phone, line1: text("an address", 200), city: text("a city", 100), region: optionalText(100), postalCode: optionalText(20), deliveryInstructions: optionalText(300), estimatedDelivery: z.union([z.literal(""), z.iso.date()]).default(""), collectionLocationId: z.union([z.literal(""), z.uuid()]).default("") })
      .parse(formObject(form));
    await db.transaction(async (tx) => {
      const [shipment] = await tx.select().from(shipments).where(eq(shipments.id, input.shipmentId)).for("update");
      if (!shipment || ["delivered", "cancelled"].includes(shipment.status)) throw new ActionError("A finished shipment cannot be edited.");
      const recipient: Party = { ...shipment.recipient, fullName: input.fullName, phone: input.phone, line1: input.line1, city: input.city, region: input.region, postalCode: input.postalCode };
      await tx
        .update(shipments)
        .set({ recipient, deliveryInstructions: input.deliveryInstructions, estimatedDelivery: input.estimatedDelivery || null, collectionLocationId: input.collectionLocationId || null, updatedAt: new Date() })
        .where(eq(shipments.id, shipment.id));
      await audit(tx, actorOf(user), "shipment.edited", "shipment", shipment.id, `Recipient before: ${shipment.recipient.fullName}, ${shipment.recipient.line1}, ${shipment.recipient.city} ${shipment.recipient.postalCode ?? ""}`);
    });
    return { ok: true, message: "Details saved." };
  });
}

export async function assignJob(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("shipments.manage");
    const input = z.object({ shipmentId: id, courierId: z.uuid("Choose a courier."), type: z.enum(["pickup", "delivery"]), note: optionalText(300) }).parse(formObject(form));
    await assignCourier(input.shipmentId, input.courierId, input.type, input.note, actorOf(user));
    return { ok: true, message: "Courier assigned." };
  });
}

export async function resolveDeliveryRequest(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("shipments.manage");
    const input = z.object({ requestId: id, decision: z.enum(["accept", "decline"]) }).parse(formObject(form));
    const [request] = await db.select().from(deliveryRequests).where(and(eq(deliveryRequests.id, input.requestId), eq(deliveryRequests.status, "open")));
    if (!request) throw new ActionError("This request was already handled.");
    if (input.decision === "accept") {
      await changeStatus(request.shipmentId, { status: "delivery_rescheduled", note: `Delivery moved to ${formatDate(request.requestedDate)}.` }, actorOf(user));
      await db.update(shipments).set({ estimatedDelivery: request.requestedDate }).where(eq(shipments.id, request.shipmentId));
    }
    await db.update(deliveryRequests).set({ status: input.decision === "accept" ? "accepted" : "declined" }).where(eq(deliveryRequests.id, request.id));
    return { ok: true, message: input.decision === "accept" ? "New date confirmed." : "Request declined." };
  });
}

export async function uploadDocument(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("shipments.manage");
    const shipmentId = id.parse(form.get("shipmentId"));
    const fileId = await storeFile(form.get("file"), { kind: "document", shipmentId, uploadedBy: user.id });
    if (!fileId) return { ok: false, errors: { file: "Choose a file." } };
    await audit(db, actorOf(user), "document.uploaded", "shipment", shipmentId, fileId);
    return { ok: true, message: "Document added." };
  });
}

export async function connectCarrier(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("shipments.manage");
    const input = z.object({ shipmentId: id, carrierId: z.uuid("Choose a carrier."), trackingNumber: text("the carrier's tracking number", 60) }).parse(formObject(form));
    await linkCarrier(input.shipmentId, input.carrierId, input.trackingNumber, actorOf(user));
    return { ok: true, message: "Carrier linked." };
  });
}

export async function syncCarrier(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("shipments.manage");
    const added = await syncShipment(id.parse(form.get("shipmentId")), actorOf(user));
    return { ok: true, message: added ? `${added} new carrier ${added === 1 ? "scan" : "scans"} added.` : "No new scans." };
  });
}

/* ── Charges and payments ── */

export async function addCharge(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("charges.manage");
    const money = z.union([z.literal(""), amount]).default("");
    const input = z
      .object({ shipmentId: id, reason: text("a reason the payer will understand", 200), duty: money, tax: money, handling: money, delivery: money, storage: money, dueAt: z.union([z.literal(""), z.iso.date()]).default(""), billTo: z.enum(["sender", "recipient"]), blocks: checkbox })
      .parse({ blocks: false, ...formObject(form) });
    const items = [
      { kind: "duty", description: "Import duty", amount: input.duty },
      { kind: "tax", description: "Import tax", amount: input.tax },
      { kind: "fee", description: "Handling", amount: input.handling },
      { kind: "fee", description: "Delivery", amount: input.delivery },
      { kind: "fee", description: "Storage", amount: input.storage },
    ].filter((item) => item.amount);
    await raiseCharge(input.shipmentId, { reason: input.reason, items, dueAt: input.dueAt ? new Date(`${input.dueAt}T23:59:59Z`) : null, blocksDelivery: input.blocks, billTo: input.billTo }, actorOf(user));
    return { ok: true, message: "Charge added. The payer has been notified." };
  });
}

export async function cancelCharge(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("charges.manage");
    await voidInvoice(id.parse(form.get("invoiceId")), "Withdrawn by staff", actorOf(user));
    return { ok: true, message: "Charge withdrawn." };
  });
}

/** Bank transfers only. Card and crypto payments can be confirmed by their provider alone. */
export async function verifyTransfer(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("payments.verify");
    const input = z
      .object({ paymentId: id, received: amount, statementReference: text("the bank statement reference", 120).refine((value) => value.length >= 4, "Use at least 4 characters."), confirmed: checkbox.refine(Boolean, "Confirm that you saw the money in the account.") })
      .parse({ confirmed: false, ...formObject(form) });
    const [payment] = await db.select().from(payments).where(eq(payments.id, input.paymentId));
    if (payment?.provider !== "bank" || payment.status !== "awaiting_verification") throw new ActionError("Only bank transfers waiting for verification can be confirmed here.");
    if (payment.userId === user.id) throw new ActionError("You cannot verify your own payment.");
    await settlePayment(payment.id, { receivedCents: toCents(input.received), source: "bank statement", note: `Statement reference ${input.statementReference}`, actor: actorOf(user) });
    return { ok: true, message: "Transfer verified and recorded." };
  });
}

export async function verifyManualCrypto(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("payments.verify");
    const input = z
      .object({ paymentId: id, received: amount, confirmed: checkbox.refine(Boolean, "Confirm that you verified the transaction on the blockchain.") })
      .parse({ confirmed: false, ...formObject(form) });
    const [payment] = await db.select().from(payments).where(eq(payments.id, input.paymentId));
    if (payment?.provider !== "manual_crypto" || payment.status !== "awaiting_verification") {
      throw new ActionError("Only manual cryptocurrency transfers waiting for verification can be approved here.");
    }
    if (payment.userId === user.id) throw new ActionError("You cannot verify your own payment.");
    if (!payment.transactionId && !payment.proofFileId) throw new ActionError("This payment has no transaction ID or proof image to verify.");
    const note = payment.transactionId ? `Blockchain transaction ID ${payment.transactionId}` : "Verified from the submitted payment proof.";
    await settlePayment(payment.id, { receivedCents: toCents(input.received), source: "blockchain", note, actor: actorOf(user) });
    return { ok: true, message: "Cryptocurrency payment verified and recorded." };
  });
}

export async function rejectTransfer(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("payments.verify");
    const input = z.object({ paymentId: id, reason: text("a reason", 200) }).parse(formObject(form));
    const [payment] = await db.select().from(payments).where(eq(payments.id, input.paymentId));
    if (!payment || !["bank", "manual_crypto"].includes(payment.provider) || payment.status !== "awaiting_verification") {
      throw new ActionError("Only manual payments waiting for verification can be declined here.");
    }
    if (payment.userId === user.id) throw new ActionError("You cannot decline your own payment.");
    if (!(await failPayment(payment.id, "failed", input.reason, actorOf(user)))) {
      throw new ActionError("This payment has already been handled.");
    }
    return { ok: true, message: "Payment declined. The payer has been notified." };
  });
}

export async function askRefund(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("payments.verify");
    const input = z.object({ paymentId: id, amount, reason: text("a reason", 300) }).parse(formObject(form));
    await requestRefund(input.paymentId, input.amount, input.reason, actorOf(user));
    return { ok: true, message: "Refund requested. Complete it from the refunds list." };
  });
}

export async function finishRefund(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("payments.verify");
    const input = z.object({ refundId: id, decision: z.enum(["complete", "reject"]), externalReference: optionalText(120) }).parse(formObject(form));
    if (input.decision === "complete") {
      await completeRefund(input.refundId, input.externalReference, actorOf(user));
      return { ok: true, message: "Refund recorded." };
    }
    const [row] = await db.update(refunds).set({ status: "rejected", completedBy: user.id, completedAt: new Date() }).where(and(eq(refunds.id, input.refundId), eq(refunds.status, "requested"))).returning();
    if (!row) throw new ActionError("This refund has already been handled.");
    await audit(db, actorOf(user), "refund.rejected", "refund", row.id, row.reference);
    return { ok: true, message: "Refund rejected." };
  });
}

/* ── Customers, staff and roles ── */

export async function updateCustomer(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("customers.manage");
    const input = z.object({ userId: id, status: z.enum(["active", "suspended"]), billingTerms: z.enum(["prepaid", "account"]), verified: checkbox, resetMfa: checkbox }).parse({ verified: false, resetMfa: false, ...formObject(form) });
    const [customer] = await db.select().from(users).where(and(eq(users.id, input.userId), eq(users.role, "customer")));
    if (!customer) throw new ActionError("Customer not found.");
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ status: input.status, billingTerms: input.billingTerms, emailVerifiedAt: input.verified ? (customer.emailVerifiedAt ?? new Date()) : null, ...(input.resetMfa ? { mfaEnabled: false, mfaSecret: null } : {}) })
        .where(eq(users.id, customer.id));
      if (input.status === "suspended") await tx.delete(sessions).where(eq(sessions.userId, customer.id));
      await audit(tx, actorOf(user), "customer.updated", "user", customer.id, `status ${customer.status} → ${input.status}; billing ${customer.billingTerms} → ${input.billingTerms}${input.resetMfa ? "; two-step sign-in reset" : ""}`);
    });
    return { ok: true, message: "Customer saved." };
  });
}

export async function saveStaff(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("staff.manage");
    const input = z
      .object({ userId: z.union([z.literal(""), z.uuid()]).default(""), firstName: text("a first name", 80), lastName: text("a last name", 80), email, phone, role: text("a role", 40), status: z.enum(["active", "suspended"]), courierVehicle: optionalText(60), courierArea: optionalText(120), password: z.string().default("") })
      .parse(formObject(form));
    const [role] = await db.select().from(roles).where(eq(roles.key, input.role));
    if (!role || role.key === "customer") return { ok: false, errors: { role: "Choose a staff role." } };
    if (role.permissions.some((permission) => !user.permissions.includes(permission)) && !["courier"].includes(role.key)) throw new ActionError("You cannot give someone more access than you have.");
    if (input.userId === user.id && (input.role !== user.role || input.status !== "active")) throw new ActionError("You cannot change your own role or suspend yourself.");
    const profile = { firstName: input.firstName, lastName: input.lastName, email: input.email, phone: input.phone, role: input.role, status: input.status, courierVehicle: input.courierVehicle || null, courierArea: input.courierArea || null };
    const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email));
    if (taken && taken.id !== input.userId) return { ok: false, errors: { email: "This email already has an account." } };
    const newPassword = input.password ? password.safeParse(input.password) : null;
    if (newPassword && !newPassword.success) return { ok: false, errors: { password: newPassword.error.issues[0].message } };
    if (!input.userId && !newPassword) return { ok: false, errors: { password: "Set a first password." } };
    const passwordHash = newPassword ? await hashPassword(input.password) : undefined;
    let staffId = input.userId;
    if (staffId) {
      await db.update(users).set({ ...profile, ...(passwordHash ? { passwordHash } : {}) }).where(eq(users.id, staffId));
      if (passwordHash || input.status === "suspended") await db.delete(sessions).where(and(eq(sessions.userId, staffId), sql`${sessions.userId} <> ${user.id}`));
    } else {
      const [row] = await db.insert(users).values({ ...profile, passwordHash: passwordHash!, emailVerifiedAt: new Date() }).returning({ id: users.id });
      staffId = row.id;
    }
    await audit(db, actorOf(user), input.userId ? "staff.updated" : "staff.created", "user", staffId, `${input.email}, ${input.role}, ${input.status}`);
    return { ok: true, redirect: "/admin/staff" };
  });
}

export async function saveRole(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("staff.manage");
    const key = text("a role", 40).parse(form.get("key"));
    if (["admin", "customer", "courier"].includes(key)) throw new ActionError("This role is fixed.");
    const permissions = form.getAll("permissions").map(String).filter((permission) => permission in PERMISSIONS && permission !== "courier.work");
    if (permissions.some((permission) => !user.permissions.includes(permission))) throw new ActionError("You cannot grant access you do not have.");
    await db.update(roles).set({ permissions }).where(eq(roles.key, key));
    await audit(db, actorOf(user), "role.updated", "role", key, permissions.join(", "));
    return { ok: true, message: "Role saved." };
  });
}

/* ── Support ── */

export async function answerTicket(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("support.manage");
    const input = z.object({ ticketId: id, message: optionalText(4000), internal: checkbox, status: z.enum(["open", "pending", "resolved", "closed"]), priority: z.enum(["low", "normal", "high", "urgent"]) }).parse({ internal: false, ...formObject(form) });
    const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, input.ticketId));
    if (!ticket) throw new ActionError("Ticket not found.");
    if (input.message) await db.insert(ticketMessages).values({ ticketId: ticket.id, authorId: user.id, fromStaff: true, internal: input.internal, body: input.message });
    await db.update(supportTickets).set({ status: input.status, priority: input.priority, assignedTo: user.id, updatedAt: new Date() }).where(eq(supportTickets.id, ticket.id));
    if (input.message && !input.internal && ticket.userId) {
      const [customer] = await db.select().from(users).where(eq(users.id, ticket.userId));
      if (customer) await notifyUser(customer, { title: `Reply to ${ticket.reference}`, body: input.message.slice(0, 280), href: `/dashboard/support/${ticket.id}` });
      await processQueue();
    }
    const guest = input.message && !input.internal && !ticket.userId;
    return { ok: true, message: guest ? `Saved. This person has no account, so reply by email to ${ticket.email} as well.` : "Ticket updated." };
  });
}

/* ── Configuration and content ── */

export async function saveSettings(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("config.manage");
    const rows = SETTING_FIELDS.map((field) => ({ key: field.key as string, value: String(form.get(field.key) ?? "").trim().slice(0, 1000) }));
    await db.insert(settings).values(rows).onConflictDoUpdate({ target: settings.key, set: { value: sql`excluded.value` } });
    await audit(db, actorOf(user), "settings.saved", "settings", "site");
    return { ok: true, message: "Settings saved." };
  });
}

export async function saveResource(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const name = String(form.get("$resource") ?? form.get("resourceName") ?? "");
    const resource = Object.hasOwn(RESOURCES, name) ? RESOURCES[name] : null;
    if (!resource) throw new ActionError("Unknown section.");
    const user = await authorize(resource.permission);
    const recordId = String(form.get("recordId") ?? "");
    if (!recordId && resource.canCreate === false) throw new ActionError("New entries cannot be added here.");
    const values: Record<string, unknown> = {};
    const errors: Record<string, string> = {};
    for (const field of resource.fields) {
      if (recordId && field.readOnlyOnEdit) continue;
      if (name === "slides" && field.key === "image") continue;
      const raw = String(form.get(field.key) ?? "").trim();
      if (field.type === "boolean") values[field.key] = raw === "on";
      else if (!raw) {
        if (field.required) errors[field.key] = `Enter ${field.label.toLowerCase()}.`;
        else values[field.key] = ["number", "decimal", "carrier"].includes(field.type) ? null : "";
      } else if (field.type === "number" || field.type === "decimal") {
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || (field.type === "number" && !Number.isInteger(parsed))) errors[field.key] = field.type === "number" ? "Enter a whole number." : "Enter a number.";
        else if (field.min !== undefined && parsed < field.min) errors[field.key] = `Enter ${field.min} or more.`;
        else values[field.key] = field.key === "lat" || field.key === "lng" || field.type === "number" ? parsed : raw;
      } else if (field.options && !field.options.includes(raw)) errors[field.key] = "Choose an option.";
      else if (field.key === "slug" && !/^[a-z0-9-]+$/.test(raw)) errors[field.key] = "Use lowercase letters, numbers and hyphens.";
      else if (/currency$/i.test(field.key) && !/^[A-Z]{3}$/.test(raw)) errors[field.key] = "Use a three-letter code such as USD.";
      else if ((field.key.endsWith("Href") || field.key === "image") && !raw.startsWith("/")) errors[field.key] = "Start with a slash, for example /track.";
      else values[field.key] = raw.slice(0, 20_000);
    }
    const imageUpload = form.get("imageUpload");
    const hasImageUpload = Boolean(imageUpload && typeof imageUpload !== "string" && imageUpload.size > 0);
    if (name === "slides" && !hasImageUpload && !recordId) errors.image = "Choose a JPG or PNG image.";
    if (name === "rates" && Number(values.maxWeightKg) <= Number(values.minWeightKg)) errors.maxWeightKg = "This must be higher than the lower limit.";
    if (Object.keys(errors).length) return { ok: false, message: "Check the highlighted fields.", errors };
    if (name === "slides" && recordId) {
      const [existingSlide] = await db.select({ image: slides.image }).from(slides).where(eq(slides.id, recordId)).limit(1);
      if (!existingSlide) throw new ActionError("This slide no longer exists. Reload the page and try again.");
      if (!hasImageUpload) values.image = existingSlide.image;
    }
    if (name === "slides" && hasImageUpload) {
      const fileId = await storeFile(imageUpload, { kind: "slide", uploadedBy: user.id, imagesOnly: true });
      if (!fileId) throw new ActionError("Choose a JPG or PNG image.");
      values.image = `/api/files/${fileId}`;
    }
    if (name === "pages") values.updatedAt = new Date();
    // A changed exchange rate becomes a new row so history is preserved.
    if (name === "exchange" && recordId) {
      const [existing] = await db.select().from(resource.table).where(eq(resource.key, recordId));
      values.currency = (existing as { currency: string }).currency;
      await db.insert(resource.table).values(values);
    } else if (recordId) await db.update(resource.table).set(values).where(eq(resource.key, recordId));
    else {
      const created = await db.insert(resource.table).values(values).onConflictDoNothing().returning();
      if (!created.length) throw new ActionError("An entry with this code or address name already exists.");
    }
    await audit(db, actorOf(user), recordId ? "config.updated" : "config.created", name, recordId || String(values.name ?? values.title ?? values.code ?? "new"), JSON.stringify(values).slice(0, 900));
    return { ok: true, redirect: `/admin/manage/${name}` };
  });
}

export async function deleteResource(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const name = String(form.get("resourceName") ?? "");
    const resource = Object.hasOwn(RESOURCES, name) ? RESOURCES[name] : null;
    if (!resource || resource.canDelete === false) throw new ActionError("This entry cannot be deleted.");
    const user = await authorize(resource.permission);
    const recordId = String(form.get("recordId"));
    try {
      await db.delete(resource.table).where(eq(resource.key, recordId));
    } catch {
      throw new ActionError("This entry is used by existing records. Switch it off instead of deleting it.");
    }
    await audit(db, actorOf(user), "config.deleted", name, recordId);
    return { ok: true, redirect: `/admin/manage/${name}` };
  });
}

export async function testCarrier(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("config.manage");
    const result = await checkCarrier(id.parse(form.get("carrierId")), actorOf(user));
    return { ok: result.health !== "unhealthy", message: result.note };
  });
}

export async function removeDemoData(): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("config.manage");
    await db.transaction(async (tx) => {
      const demo = (await tx.select({ id: shipments.id }).from(shipments).where(eq(shipments.isDemo, true))).map((row) => row.id);
      if (!demo.length) return;
      const demoPayments = (await tx.select({ id: payments.id }).from(payments).where(inArray(payments.shipmentId, demo))).map((row) => row.id);
      if (demoPayments.length) await tx.delete(refunds).where(inArray(refunds.paymentId, demoPayments));
      await tx.delete(payments).where(inArray(payments.shipmentId, demo));
      await tx.delete(invoices).where(inArray(invoices.shipmentId, demo));
      await tx.delete(carrierShipments).where(inArray(carrierShipments.shipmentId, demo));
      await tx.update(supportTickets).set({ shipmentId: null }).where(inArray(supportTickets.shipmentId, demo));
      await tx.execute(sql`delete from delivery_proofs where shipment_id in (select id from shipments where is_demo)`);
      await tx.delete(shipments).where(inArray(shipments.id, demo));
      await audit(tx, actorOf(user), "demo.removed", "system", "demo", `${demo.length} shipments`);
    });
    return { ok: true, message: "Demonstration shipments removed." };
  });
}

/** Difference between what payments say and what invoices say, for reconciliation. */
export async function reconcile(): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("payments.verify");
    const rows = await db
      .select({ number: invoices.number, paid: invoices.amountPaid, received: sql<string>`coalesce(sum(${payments.amountReceived} - ${payments.amountRefunded}), 0)` })
      .from(invoices)
      .leftJoin(payments, and(eq(payments.invoiceId, invoices.id), inArray(payments.status, ["paid", "partial", "refunded"])))
      .groupBy(invoices.id);
    const mismatched = rows.filter((row) => toCents(row.paid) !== toCents(row.received));
    await audit(db, actorOf(user), "payments.reconciled", "system", "payments", `${rows.length} invoices, ${mismatched.length} mismatched`);
    if (!mismatched.length) return { ok: true, message: `${rows.length} invoices checked. Every balance matches its verified payments.` };
    return { ok: false, message: `Review ${mismatched.map((row) => `${row.number} (difference ${fromCents(toCents(row.paid) - toCents(row.received))})`).join(", ")}.` };
  });
}
