import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { resolveDeliveryRequest } from "@/app/actions/staff";
import { ActionForm, Submit } from "@/components/form";
import { Empty, PageHead, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { deliveryRequests, pickupRequests, shipmentAssignments, shipments, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatDate, humanise } from "@/lib/format";

export const metadata: Metadata = { title: "Pickups and requests" };

export default async function PickupsPage() {
  await requirePermission("shipments.manage");
  const [pickups, requests, couriers, load] = await Promise.all([
    db.select({ pickup: pickupRequests, shipment: shipments }).from(pickupRequests).innerJoin(shipments, eq(shipments.id, pickupRequests.shipmentId)).where(inArray(pickupRequests.status, ["scheduled", "assigned"])).orderBy(asc(pickupRequests.pickupDate), asc(pickupRequests.window)).limit(100),
    db.select({ request: deliveryRequests, shipment: shipments }).from(deliveryRequests).innerJoin(shipments, eq(shipments.id, deliveryRequests.shipmentId)).where(eq(deliveryRequests.status, "open")).orderBy(asc(deliveryRequests.createdAt)),
    db.select().from(users).where(and(eq(users.role, "courier"), eq(users.status, "active"))).orderBy(asc(users.firstName)),
    db.select({ courierId: shipmentAssignments.courierId, type: shipmentAssignments.type, total: count() }).from(shipmentAssignments).where(eq(shipmentAssignments.status, "assigned")).groupBy(shipmentAssignments.courierId, shipmentAssignments.type),
  ]);
  const jobs = (id: string, type: string) => load.find((row) => row.courierId === id && row.type === type)?.total ?? 0;
  return (
    <>
      <PageHead title="Pickups and requests" />
      <div className="space-y-6">
        <Panel title="Upcoming pickups" flush>
          {pickups.length ? <table className="rtable"><thead><tr><th>Date</th><th>Window</th><th>Address</th><th>Shipment</th><th>Status</th></tr></thead><tbody>{pickups.map(({ pickup, shipment }) => <tr key={pickup.id}><td data-label="Date" className="font-medium">{formatDate(pickup.pickupDate)}</td><td data-label="Window">{pickup.window}</td><td data-label="Address">{shipment.sender.fullName}, {shipment.sender.line1}, {shipment.sender.city}</td><td data-label="Shipment"><Link className="link code" href={`/admin/shipments/${shipment.id}`}>{shipment.trackingNumber}</Link></td><td data-label="Status"><Status value={pickup.status} label={pickup.status === "scheduled" ? "Needs a courier" : undefined} /></td></tr>)}</tbody></table> : <Empty title="No pickups waiting" />}
        </Panel>
        <Panel title="Requests for another delivery date" flush>
          {requests.length ? <ul>{requests.map(({ request, shipment }) => <li key={request.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-sand p-5 last:border-0"><div><Link className="link code" href={`/admin/shipments/${shipment.id}`}>{shipment.trackingNumber}</Link><p>Asks for {formatDate(request.requestedDate)}. {request.note}</p></div><ActionForm action={resolveDeliveryRequest} className="flex flex-wrap gap-2"><input type="hidden" name="requestId" value={request.id} /><Submit name="decision" value="accept" className="btn btn-ink btn-sm">Confirm date</Submit><Submit name="decision" value="decline" className="btn btn-line btn-sm">Decline</Submit></ActionForm></li>)}</ul> : <Empty title="No open requests" />}
        </Panel>
        <Panel title="Courier workload" flush>
          {couriers.length ? <table className="rtable"><thead><tr><th>Courier</th><th>Area</th><th>Vehicle</th><th>Pickups</th><th>Deliveries</th><th>Availability</th></tr></thead><tbody>{couriers.map((courier) => <tr key={courier.id}><td data-label="Courier" className="font-medium">{courier.firstName} {courier.lastName}</td><td data-label="Area">{courier.courierArea ?? "Not set"}</td><td data-label="Vehicle">{courier.courierVehicle ?? "Not set"}</td><td data-label="Pickups">{jobs(courier.id, "pickup")}</td><td data-label="Deliveries">{jobs(courier.id, "delivery")}</td><td data-label="Availability">{humanise(courier.courierStatus)}</td></tr>)}</tbody></table> : <Empty title="No couriers yet" />}
        </Panel>
      </div>
    </>
  );
}
