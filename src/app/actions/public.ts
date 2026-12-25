"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { deliveryRequests, files, invoices, payments, shipments, supportTickets, ticketMessages } from "@/db/schema";
import { amount, email, formObject, handle, optionalText, phone, text, type ActionState } from "@/lib/action";
import { viewerFor, grantAccess } from "@/lib/access";
import { ActionError, allowRequest, clientIp, getUser, siteUrl } from "@/lib/auth";
import { newReference, normaliseTracking, TRACKING_PATTERN } from "@/lib/crypto";
import { PACKAGE_CATEGORIES, TICKET_CATEGORIES } from "@/lib/status";
import { audit, storeFile, SYSTEM } from "@/lib/services/platform";
import { failPayment, startPayment } from "@/lib/services/payments";
import { getQuote, type QuoteResult } from "@/lib/services/pricing";
import { verifyTurnstile } from "@/lib/services/turnstile";

function isDuplicateManualTransaction(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505" &&
    "constraint" in error && error.constraint === "payments_manual_tx_uq";
}

export async function findShipment(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const number = normaliseTracking(String(form.get("tracking") ?? ""));
    if (!number) return { ok: false, errors: { tracking: "Enter your tracking number." } };
    if (!TRACKING_PATTERN.test(number)) return { ok: false, errors: { tracking: "Tracking numbers start with PTL and have 13 characters. Check for a missing one." } };
    if (!(await allowRequest(`track:${await clientIp()}`, 30, 300))) return { ok: false, errors: { tracking: "Too many searches. Wait a few minutes and try again." } };
    const [row] = await db.select({ id: shipments.id }).from(shipments).where(eq(shipments.trackingNumber, number));
    if (!row) return { ok: false, errors: { tracking: "We could not find this number. Check it against your confirmation message." } };
    return { ok: true, redirect: `/track/${number}` };
  });
}

const packageRow = z.object({
  quantity: z.coerce.number("Enter a quantity.").int("Use a whole number.").min(1, "Enter at least 1.").max(200, "Contact us for more than 200 pieces."),
  weightKg: z.coerce.number("Enter a weight.").positive("Enter a weight above zero.").max(20_000, "That weight is too high."),
  lengthCm: z.coerce.number("Enter a length.").positive("Enter a length above zero.").max(1500, "That is too long."),
  widthCm: z.coerce.number("Enter a width.").positive("Enter a width above zero.").max(1500, "That is too wide."),
  heightCm: z.coerce.number("Enter a height.").positive("Enter a height above zero.").max(1500, "That is too high."),
});

const quoteSchema = z.object({
  originCountry: text("an origin country", 2),
  destinationCountry: text("a destination country", 2),
  category: z.enum(PACKAGE_CATEGORIES as [string, ...string[]], "Choose a package type."),
  declaredValue: z.union([z.literal(""), amount]).default(""),
  currency: z.string().length(3),
  packages: z.array(packageRow).min(1).max(20),
  serviceSlug: z.string().max(80).optional(),
  addOns: z.array(z.string().max(40)).max(10).optional(),
});

/** Used by the calculator and by the booking flow. */
export async function requestQuote(input: unknown): Promise<{ ok: true; quote: QuoteResult } | { ok: false; message: string; errors?: Record<string, string | undefined> }> {
  let quote: QuoteResult | null = null;
  const state = await handle(async () => {
    if (!(await allowRequest(`quote:${await clientIp()}`, 60, 300))) throw new ActionError("Too many price checks. Wait a few minutes and try again.");
    quote = await getQuote(quoteSchema.parse(input));
    return { ok: true };
  });
  return state?.ok && quote ? { ok: true, quote } : { ok: false, message: state?.message ?? "We could not calculate a price.", errors: state?.errors };
}

export async function sendInquiry(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    if (form.get("website")) return { ok: true, message: "Thank you. We received your message." };
    const input = z
      .object({
        name: text("your full name", 120),
        email,
        phone: z.union([z.literal(""), phone]).default(""),
        category: z.enum(TICKET_CATEGORIES as [string, ...string[]], "Choose a category."),
        subject: text("a subject", 160),
        message: text("your message", 4000).refine((value) => value.length >= 10, "Add a little more detail."),
      })
      .parse(formObject(form));
    if (!(await allowRequest(`contact:${await clientIp()}`, 5, 3600))) throw new ActionError("You have sent several messages already. Try again in an hour.");
      await verifyTurnstile(form, "contact");
    const user = await getUser();
    const reference = newReference("TKT");
    const fileId = await storeFile(form.get("attachment"), { kind: "ticket", uploadedBy: user?.id });
    await db.transaction(async (tx) => {
      const [ticket] = await tx
        .insert(supportTickets)
        .values({ reference, userId: user?.id, source: "contact_form", name: input.name, email: input.email, phone: input.phone, category: input.category, subject: input.subject })
        .returning();
      await tx.insert(ticketMessages).values({ ticketId: ticket.id, authorId: user?.id, body: input.message, fileId });
      if (fileId) await tx.update(files).set({ ticketId: ticket.id }).where(eq(files.id, fileId));
    });
    return { ok: true, message: `Thank you. We received your message. Your reference is ${reference}.` };
  });
}

/** Sender or recipient proves who they are with an email or postcode stored on the shipment. */
export async function confirmIdentity(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const number = normaliseTracking(String(form.get("tracking") ?? ""));
    const answer = String(form.get("answer") ?? "").trim().toLowerCase();
    if (!answer) return { ok: false, errors: { answer: "Enter an email address or postcode." } };
    const limited = !(await allowRequest(`identity:${number}`, 12, 3600)) || !(await allowRequest(`identity:${await clientIp()}`, 10, 900));
    if (limited) throw new ActionError("Too many attempts. Try again later or contact support.");
    const [shipment] = await db.select().from(shipments).where(eq(shipments.trackingNumber, number));
    const compact = (value?: string) => (value ?? "").toLowerCase().replace(/\s/g, "");
    const matches = (party: { email: string; postalCode?: string }) =>
      answer.includes("@") ? party.email.toLowerCase() === answer : compact(answer).length >= 4 && compact(party.postalCode) === compact(answer);
    if (shipment && matches(shipment.recipient)) await grantAccess(shipment.id, "recipient");
    else if (shipment && matches(shipment.sender)) await grantAccess(shipment.id, "sender");
    else return { ok: false, errors: { answer: "That does not match this shipment. Use the email or postcode given when it was booked." } };
    return { ok: true };
  });
}

export async function requestDeliveryChange(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const input = z
      .object({ tracking: z.string(), type: z.enum(["instructions", "reschedule"]), requestedDate: z.string().optional(), note: optionalText(300) })
      .parse(formObject(form));
    const [shipment] = await db.select().from(shipments).where(eq(shipments.trackingNumber, normaliseTracking(input.tracking)));
    if (!shipment || (await viewerFor(shipment, await getUser())) === "public") throw new ActionError("Confirm who you are first.");
    if (["out_for_delivery", "delivered", "cancelled", "return_to_sender"].includes(shipment.status)) throw new ActionError("Delivery details can no longer be changed online. Contact support.");
    if (input.type === "instructions") {
      if (!input.note) return { ok: false, errors: { note: "Enter your instructions." } };
      await db.transaction(async (tx) => {
        await tx.update(shipments).set({ deliveryInstructions: input.note, updatedAt: new Date() }).where(eq(shipments.id, shipment.id));
        await audit(tx, { id: null, label: "Tracking page visitor (confirmed)" }, "shipment.instructions", "shipment", shipment.id, input.note);
      });
      return { ok: true, message: "Your instructions were saved for the courier." };
    }
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    const latest = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    if (!input.requestedDate || input.requestedDate < tomorrow || input.requestedDate > latest) return { ok: false, errors: { requestedDate: "Choose a date from tomorrow up to 30 days ahead." } };
    await db.transaction(async (tx) => {
      await tx.update(deliveryRequests).set({ status: "replaced" }).where(and(eq(deliveryRequests.shipmentId, shipment.id), eq(deliveryRequests.type, "reschedule"), eq(deliveryRequests.status, "open")));
      await tx.insert(deliveryRequests).values({ shipmentId: shipment.id, type: "reschedule", requestedDate: input.requestedDate, note: input.note });
    });
    return { ok: true, message: "Request sent. The tracking page will change once operations confirm the date." };
  });
}

export async function beginPayment(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const input = z.object({
      token: z.string().min(20),
      method: z.enum(["card", "crypto", "crypto_manual", "bank_transfer"], "Choose a payment method."),
      note: optionalText(200),
      transactionId: z.string().trim().max(200).regex(/^[A-Za-z0-9._:/+=-]*$/, "Use a valid blockchain transaction ID.").default(""),
    }).parse(formObject(form));
    const proof = form.get("proof");
    if (proof !== null && typeof proof === "string" && proof.length > 0) throw new ActionError("Upload an image file for payment proof.");
    const hasProof = proof !== null && typeof proof !== "string" && proof.size > 0;
    if (input.method === "bank_transfer" && !hasProof) throw new ActionError("Upload an image of your bank payment confirmation.");
    if (input.method === "crypto_manual" && !input.transactionId && !hasProof) {
      throw new ActionError("Enter the blockchain transaction ID or upload an image of your payment.");
    }
    if (input.method === "crypto_manual" && input.transactionId) {
      const [duplicate] = await db.select({ id: payments.id }).from(payments).where(eq(payments.transactionId, input.transactionId)).limit(1);
      if (duplicate) throw new ActionError("This blockchain transaction ID has already been submitted.");
    }
    if (!(await allowRequest(`pay:${await clientIp()}`, 20, 600))) throw new ActionError("Too many payment attempts. Wait a few minutes and try again.");
    const user = await getUser();
    const { payment, url } = await startPayment(input.token, input.method, { origin: await siteUrl(), note: input.note, userId: user?.id });
    if (input.method === "bank_transfer" || input.method === "crypto_manual") {
      try {
        await db.transaction(async (tx) => {
          const proofFileId = await storeFile(proof, {
            kind: "payment_proof",
            uploadedBy: user?.id ?? null,
            imagesOnly: true,
          }, tx);
          const [updated] = await tx.update(payments)
            .set({ proofFileId, transactionId: input.transactionId || null })
            .where(and(eq(payments.id, payment.id), eq(payments.status, "awaiting_verification")))
            .returning({ id: payments.id });
          if (!updated) throw new ActionError("This payment is no longer waiting for evidence.");
        });
      } catch (error) {
        await failPayment(payment.id, "failed", "The payment evidence could not be saved.");
        if (isDuplicateManualTransaction(error)) throw new ActionError("This blockchain transaction ID has already been submitted.");
        throw error;
      }
    }
    const local = new URL(url);
    return { ok: true, redirect: local.pathname.startsWith("/pay/") ? `${local.pathname}${local.search}` : url };
  });
}

/** Lets a payer withdraw a bank transfer they reported by mistake, so they can pay another way. */
export async function withdrawTransfer(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const input = z.object({ token: z.string().min(20), reference: z.string() }).parse(formObject(form));
    const [row] = await db.select({ payment: payments }).from(payments).innerJoin(invoices, eq(invoices.id, payments.invoiceId)).where(and(eq(invoices.publicToken, input.token), eq(payments.reference, input.reference), eq(payments.status, "awaiting_verification")));
    if (!row) throw new ActionError("This transfer can no longer be withdrawn.");
    await db.update(payments).set({ status: "failed", failureReason: "Withdrawn by the payer." }).where(and(eq(payments.id, row.payment.id), eq(payments.status, "awaiting_verification")));
    await audit(db, SYSTEM, "payment.withdrawn", "payment", row.payment.id, row.payment.reference);
    return { ok: true, redirect: `/pay/${input.token}` };
  });
}
