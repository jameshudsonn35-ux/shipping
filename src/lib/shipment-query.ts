import { and, count, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { shipments, shippingServices } from "@/db/schema";
import { GROUPS } from "./status";

export type ShipmentFilters = { q?: string; group?: string; from?: string; to?: string; page?: string; userId?: string; delivered?: boolean };
export const PAGE_SIZE = 12;
const day = (value?: string) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);

/** Shared, paginated shipment search used by customers and staff. */
export async function searchShipments(filters: ShipmentFilters) {
  const where: (SQL | undefined)[] = [filters.userId ? eq(shipments.userId, filters.userId) : undefined];
  const query = filters.q?.trim().slice(0, 80);
  if (query) {
    const pattern = `%${query.replace(/[%_\\]/g, "\\$&")}%`;
    where.push(or(ilike(shipments.trackingNumber, pattern), ilike(shipments.reference, pattern), sql`${shipments.recipient}->>'fullName' ilike ${pattern}`, sql`${shipments.sender}->>'fullName' ilike ${pattern}`, sql`${shipments.recipient}->>'city' ilike ${pattern}`));
  }
  if (filters.group && GROUPS[filters.group]) where.push(inArray(shipments.status, GROUPS[filters.group]));
  const from = day(filters.from);
  const to = day(filters.to);
  if (from) where.push(gte(shipments.createdAt, new Date(`${from}T00:00:00Z`)));
  if (to) where.push(lte(shipments.createdAt, new Date(`${to}T23:59:59Z`)));
  const condition = and(...where);
  const page = Math.max(1, Math.floor(Number(filters.page)) || 1);
  const [rows, [{ total }]] = await Promise.all([
    db.select({ shipment: shipments, service: shippingServices.name }).from(shipments).innerJoin(shippingServices, eq(shippingServices.id, shipments.serviceId)).where(condition).orderBy(desc(shipments.createdAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
    db.select({ total: count() }).from(shipments).where(condition),
  ]);
  return { rows, total, page, pages: Math.ceil(total / PAGE_SIZE) };
}

export async function statusCounts(userId?: string) {
  const rows = await db.select({ status: shipments.status, total: count() }).from(shipments).where(userId ? eq(shipments.userId, userId) : undefined).groupBy(shipments.status);
  const byStatus = new Map(rows.map((row) => [row.status, row.total]));
  const sum = (keys: string[]) => keys.reduce((total, key) => total + (byStatus.get(key) ?? 0), 0);
  const total = rows.reduce((value, row) => value + row.total, 0);
  return { byStatus, sum, total, active: total - sum(["delivered", "cancelled", "shipment_created"]) };
}
