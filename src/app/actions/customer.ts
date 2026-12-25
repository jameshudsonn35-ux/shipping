"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { addresses, countries, files, shipments, supportTickets, ticketMessages, users, type Party } from "@/db/schema";
import { checkbox, email, formObject, handle, id, optionalText, phone, text, type ActionState } from "@/lib/action";
import { ActionError, allowRequest, can, getUser } from "@/lib/auth";
import { newReference } from "@/lib/crypto";
import { HANDLING_OPTIONS, PACKAGE_CATEGORIES, PACKAGING_TYPES, PICKUP_WINDOWS, TICKET_CATEGORIES } from "@/lib/status";
import { actorOf, storeFile } from "@/lib/services/platform";
import { createBooking } from "@/lib/services/shipments";
import { markRead } from "@/lib/services/notify";

async function signedIn() {
  const user = await getUser();
  if (!user) throw new ActionError("Your session has ended. Sign in again.");
  return user;
}

const addressFields = {
  fullName: text("a full name", 120),
  businessName: optionalText(120),
  email: z.union([z.literal(""), email]).default(""),
  phone,
  line1: text("a street address", 200),
  city: text("a city", 100),
  region: optionalText(100),
  postalCode: optionalText(20),
  countryCode: text("a country", 2),
};

async function checkPostal(countryCode: string, postalCode: string, field: string) {
  const [country] = await db.select().from(countries).where(eq(countries.code, countryCode));
  if (!country) return { [field.replace("postalCode", "countryCode")]: "Choose a country." };
  return country.postalRequired && !postalCode ? { [field]: `A postal code is needed for ${country.name}.` } : null;
}

export async function saveAddress(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await signedIn();
    const { addressId, ...input } = z
      .object({ addressId: z.union([z.literal(""), z.uuid()]).default(""), label: text("a label", 60), type: z.enum(["sender", "recipient", "home", "office"]), ...addressFields })
      .parse(formObject(form));
    const errors = await checkPostal(input.countryCode, input.postalCode, "postalCode");
    if (errors) return { ok: false, message: "Check the highlighted fields.", errors };
    if (addressId) await db.update(addresses).set(input).where(and(eq(addresses.id, addressId), eq(addresses.userId, user.id)));
    else await db.insert(addresses).values({ ...input, userId: user.id });
    return { ok: true, redirect: "/dashboard/addresses" };
  });
}

export async function deleteAddress(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await signedIn();
    await db.delete(addresses).where(and(eq(addresses.id, id.parse(form.get("addressId"))), eq(addresses.userId, user.id)));
    return { ok: true, message: "Address removed." };
  });
}

const packageRow = z.object({
  quantity: z.coerce.number().int().min(1).max(200),
  weightKg: z.coerce.number().positive().max(20_000),
  lengthCm: z.coerce.number().positive().max(1500),
  widthCm: z.coerce.number().positive().max(1500),
  heightCm: z.coerce.number().positive().max(1500),
});
const party = z.object({ ...addressFields, email });

const bookingSchema = z
  .object({
    sender: party,
    recipient: party,
    deliveryInstructions: optionalText(300),
    shareSenderContact: checkbox,
    description: text("a package description", 200),
    category: z.enum(PACKAGE_CATEGORIES as [string, ...string[]]),
    packagingType: z.enum(PACKAGING_TYPES as [string, ...string[]]),
    specialHandling: z.array(z.enum(HANDLING_OPTIONS as [string, ...string[]])),
    declaredValue: z.string().regex(/^\d{1,9}(\.\d{1,2})?$/, "Enter the value of the contents."),
    packages: z.array(packageRow).min(1).max(20),
    serviceSlug: text("a service", 80),
    addOns: z.array(z.string()).max(10),
    currency: z.string().length(3),
    handover: z.enum(["pickup", "dropoff"]),
    pickupDate: z.union([z.literal(""), z.iso.date()]).optional(),
    pickupWindow: z.union([z.literal(""), z.enum(PICKUP_WINDOWS as [string, ...string[]])]).optional(),
    dropoffLocationId: z.union([z.literal(""), z.uuid()]).optional(),
    expectedTotal: z.string().optional(),
    accepted: z.literal(true, "Confirm that the package contains no prohibited items."),
    customerEmail: z.union([z.literal(""), email]).optional(),
    saveRecipient: z.boolean().optional(),
  });

export async function submitBooking(payload: unknown): Promise<ActionState> {
  return handle(async () => {
    const user = await signedIn();
    if (!(await allowRequest(`booking:${user.id}`, 20, 3600))) throw new ActionError("You have made many bookings in the last hour. Contact support for bulk shipping.");
    const { customerEmail, accepted: _accepted, saveRecipient, ...input } = bookingSchema.parse(payload);
    for (const side of ["sender", "recipient"] as const) {
      const errors = await checkPostal(input[side].countryCode, input[side].postalCode, `${side}.postalCode`);
      if (errors) return { ok: false, message: Object.values(errors)[0], errors };
    }
    let owner: typeof users.$inferSelect = user;
    const staffBooking = can(user, "shipments.manage");
    if (staffBooking) {
      const [customer] = await db.select().from(users).where(and(eq(users.email, customerEmail ?? ""), eq(users.role, "customer")));
      if (!customer) throw new ActionError("Enter the email of an existing customer account.");
      owner = customer;
    } else if (user.role !== "customer") throw new ActionError("Bookings are made from customer accounts.");
    const { shipment, invoice } = await createBooking({ ...input, sender: input.sender as Party, recipient: input.recipient as Party }, owner, actorOf(user));
    if (saveRecipient && !staffBooking) {
      await db.insert(addresses).values({ ...input.recipient, userId: user.id, label: input.recipient.fullName, type: "recipient" });
    }
    if (staffBooking) return { ok: true, redirect: `/admin/shipments/${shipment.id}` };
    return { ok: true, redirect: owner.billingTerms === "account" ? `/dashboard/shipments/${shipment.id}` : `/pay/${invoice.publicToken}` };
  });
}

export async function openTicket(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await signedIn();
    const input = z
      .object({ category: z.enum(TICKET_CATEGORIES as [string, ...string[]], "Choose a category."), subject: text("a subject", 160), message: text("your message", 4000), shipmentId: z.union([z.literal(""), z.uuid()]).default(""), priority: z.enum(["low", "normal", "high"]).default("normal") })
      .parse(formObject(form));
    if (!(await allowRequest(`ticket:${user.id}`, 10, 3600))) throw new ActionError("You have opened several tickets already. Add to an existing one instead.");
    if (input.shipmentId) {
      const [owned] = await db.select({ id: shipments.id }).from(shipments).where(and(eq(shipments.id, input.shipmentId), eq(shipments.userId, user.id)));
      if (!owned) throw new ActionError("Choose one of your own shipments.");
    }
    const fileId = await storeFile(form.get("attachment"), { kind: "ticket", uploadedBy: user.id });
    const ticket = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(supportTickets)
        .values({ reference: newReference("TKT"), userId: user.id, shipmentId: input.shipmentId || null, name: `${user.firstName} ${user.lastName}`, email: user.email, phone: user.phone, category: input.category, subject: input.subject, priority: input.priority })
        .returning();
      await tx.insert(ticketMessages).values({ ticketId: row.id, authorId: user.id, body: input.message, fileId });
      if (fileId) await tx.update(files).set({ ticketId: row.id }).where(eq(files.id, fileId));
      return row;
    });
    return { ok: true, redirect: `/dashboard/support/${ticket.id}` };
  });
}

export async function replyToTicket(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await signedIn();
    const input = z.object({ ticketId: id, message: text("a reply", 4000) }).parse(formObject(form));
    const [ticket] = await db.select().from(supportTickets).where(and(eq(supportTickets.id, input.ticketId), eq(supportTickets.userId, user.id)));
    if (!ticket) throw new ActionError("Ticket not found.");
    if (!(await allowRequest(`reply:${user.id}`, 30, 3600))) throw new ActionError("Too many replies. Try again later.");
    const fileId = await storeFile(form.get("attachment"), { kind: "ticket", ticketId: ticket.id, uploadedBy: user.id });
    await db.insert(ticketMessages).values({ ticketId: ticket.id, authorId: user.id, body: input.message, fileId });
    await db.update(supportTickets).set({ status: "open", updatedAt: new Date() }).where(eq(supportTickets.id, ticket.id));
    return { ok: true, message: "Reply sent." };
  });
}

export async function markAllRead(): Promise<ActionState> {
  return handle(async () => {
    await markRead((await signedIn()).id);
    return { ok: true };
  });
}
