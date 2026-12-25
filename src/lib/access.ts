import { cookies } from "next/headers";
import type { Shipment } from "@/db/schema";
import { can, cookieOptions, type SessionUser } from "./auth";
import { safeEqual, sign } from "./crypto";

export type Viewer = "staff" | "sender" | "recipient" | "public";

const cookieName = (shipmentId: string) => `ptl_access_${shipmentId.slice(0, 8)}`;

/** Decides how much of a shipment the current visitor may see. */
export async function viewerFor(shipment: Pick<Shipment, "id" | "userId">, user: SessionUser | null): Promise<Viewer> {
  if (user && can(user, "shipments.view")) return "staff";
  if (user && shipment.userId === user.id) return "sender";
  const value = (await cookies()).get(cookieName(shipment.id))?.value;
  if (!value) return "public";
  const [role, expires, signature] = value.split(".");
  if ((role !== "sender" && role !== "recipient") || Number(expires) < Date.now()) return "public";
  return safeEqual(signature ?? "", sign(`${shipment.id}.${role}.${expires}`)) ? role : "public";
}

export async function grantAccess(shipmentId: string, role: "sender" | "recipient") {
  const seconds = 60 * 60 * 24;
  const expires = Date.now() + seconds * 1000;
  (await cookies()).set(cookieName(shipmentId), `${role}.${expires}.${sign(`${shipmentId}.${role}.${expires}`)}`, await cookieOptions(seconds));
}
