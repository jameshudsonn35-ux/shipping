"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { shipmentAssignments, shipments, users } from "@/db/schema";
import { checkbox, formObject, handle, id, optionalText, text, type ActionState } from "@/lib/action";
import { ActionError, authorize } from "@/lib/auth";
import { actorOf, storeFile } from "@/lib/services/platform";
import { changeStatus } from "@/lib/services/shipments";

/** Every courier action starts here: the job must be open and assigned to the caller. */
async function openJob(form: FormData, type: "pickup" | "delivery") {
  const user = await authorize("courier.work");
  const [row] = await db
    .select({ assignment: shipmentAssignments, shipment: shipments })
    .from(shipmentAssignments)
    .innerJoin(shipments, eq(shipments.id, shipmentAssignments.shipmentId))
    .where(and(eq(shipmentAssignments.id, id.parse(form.get("assignmentId"))), eq(shipmentAssignments.courierId, user.id), eq(shipmentAssignments.status, "assigned"), eq(shipmentAssignments.type, type)));
  if (!row) throw new ActionError("This job is no longer assigned to you.");
  return { ...row, user, actor: actorOf(user) };
}

export async function confirmPickup(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const { shipment, actor } = await openJob(form, "pickup");
    const input = z.object({ checked: checkbox.refine(Boolean, "Check the package against the booking first."), note: optionalText(300) }).parse({ checked: false, ...formObject(form) });
    await changeStatus(shipment.id, { status: "picked_up", note: input.note || "Collected from the sender.", locationText: shipment.sender.city, source: "courier" }, actor);
    return { ok: true, redirect: "/courier" };
  });
}

export async function startDelivery(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const { shipment, actor } = await openJob(form, "delivery");
    await changeStatus(shipment.id, { status: "out_for_delivery", locationText: shipment.recipient.city, source: "courier" }, actor);
    return { ok: true, message: "Marked as out for delivery." };
  });
}

export async function recordAttempt(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const { shipment, actor } = await openJob(form, "delivery");
    const input = z.object({ reason: text("a reason", 100), note: optionalText(300) }).parse(formObject(form));
    await changeStatus(shipment.id, { status: "delivery_attempted", note: [input.reason, input.note].filter(Boolean).join(". "), locationText: shipment.recipient.city, source: "courier" }, actor);
    return { ok: true, message: "Attempt recorded. The recipient has been notified." };
  });
}

export async function reportException(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const kind = form.get("jobType") === "pickup" ? "pickup" : "delivery";
    const { shipment, actor } = await openJob(form, kind);
    const input = z.object({ status: z.enum(["delayed", "address_issue"], "Choose what went wrong."), note: text("what happened", 300) }).parse(formObject(form));
    await changeStatus(shipment.id, { status: input.status, note: input.note, locationText: kind === "pickup" ? shipment.sender.city : shipment.recipient.city, source: "courier" }, actor);
    return { ok: true, message: "Reported to operations." };
  });
}

export async function completeDelivery(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const { shipment, actor, user } = await openJob(form, "delivery");
    const input = z
      .object({ receivedBy: text("the name of the person who received it", 120), relationship: z.enum(["recipient", "family", "colleague", "neighbour", "reception"]), signature: z.string().max(60_000).regex(/^(|[MLml0-9., -]+)$/, "Ask for the signature again.").default(""), confirmed: checkbox.refine(Boolean, "Confirm the handover.") })
      .parse({ confirmed: false, ...formObject(form) });
    if (shipment.status !== "out_for_delivery") throw new ActionError("Start the delivery first.");
    const photoFileId = await storeFile(form.get("photo"), { kind: "proof", shipmentId: shipment.id, uploadedBy: user.id, imagesOnly: true });
    if (!input.signature && !photoFileId) throw new ActionError("Add a signature or a photo as proof of delivery.");
    await changeStatus(
      shipment.id,
      { status: "delivered", note: `Received by ${input.relationship === "recipient" ? "the recipient" : `a ${input.relationship === "family" ? "family member" : input.relationship}`}.`, locationText: shipment.recipient.city, source: "courier", proof: { receivedBy: input.receivedBy, relationship: input.relationship, signature: input.signature || null, photoFileId, location: shipment.recipient.city, courierId: user.id } },
      actor,
    );
    return { ok: true, redirect: "/courier?done=1" };
  });
}

export async function setAvailability(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await authorize("courier.work");
    const status = z.enum(["available", "on_break", "off_duty"]).parse(form.get("courierStatus"));
    await db.update(users).set({ courierStatus: status }).where(eq(users.id, user.id));
    return { ok: true, message: "Saved." };
  });
}
