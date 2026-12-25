import Link from "next/link";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { ArrowRight } from "lucide-react";
import { setAvailability } from "@/app/actions/courier";
import { ActionForm, Select, Submit } from "@/components/form";
import { Empty, Notice, PageHead, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { pickupRequests, shipmentAssignments, shipments } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/format";

export default async function CourierHome({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const [{ done }, user] = await Promise.all([searchParams, requirePermission("courier.work")]);
  const query = () => db.select({ job: shipmentAssignments, shipment: shipments, pickup: pickupRequests }).from(shipmentAssignments).innerJoin(shipments, eq(shipments.id, shipmentAssignments.shipmentId)).leftJoin(pickupRequests, eq(pickupRequests.shipmentId, shipments.id));
  const [open, finished] = await Promise.all([
    query().where(and(eq(shipmentAssignments.courierId, user.id), eq(shipmentAssignments.status, "assigned"))).orderBy(asc(shipmentAssignments.createdAt)),
    query().where(and(eq(shipmentAssignments.courierId, user.id), ne(shipmentAssignments.status, "assigned"))).orderBy(desc(shipmentAssignments.createdAt)).limit(10),
  ]);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHead title="My jobs" intro={open.length ? `${open.length} open` : "You are all caught up."} />
      {done && <div className="mb-5"><Notice tone="done">Delivery recorded. The sender and recipient have been notified.</Notice></div>}
      {(["pickup", "delivery"] as const).map((type) => {
        const jobs = open.filter((row) => row.job.type === type);
        return (
          <section key={type} className="mb-8">
            <h2 className="mb-3 text-xl font-bold">{type === "pickup" ? "Pickups" : "Deliveries"} ({jobs.length})</h2>
            {jobs.length ? <ul className="space-y-3">{jobs.map(({ job, shipment, pickup }) => { const stop = type === "pickup" ? shipment.sender : shipment.recipient; return (
              <li key={job.id}><Link href={`/courier/${job.id}`} className="panel flex items-center justify-between gap-4 p-5 transition active:bg-cream"><span className="min-w-0"><span className="block font-display text-lg font-bold">{stop.fullName}</span><span className="block text-muted-deep">{stop.line1}, {stop.city} {stop.postalCode}</span><span className="mt-2 flex flex-wrap items-center gap-2 text-sm">{type === "pickup" && pickup && <strong>{formatDate(pickup.pickupDate)}, {pickup.window}</strong>}{type === "delivery" && <Status value={shipment.status} />}</span></span><ArrowRight className="size-5 shrink-0 text-burnt" aria-hidden="true" /></Link></li>
            ); })}</ul> : <Panel><p className="text-muted-deep">None assigned.</p></Panel>}
          </section>
        );
      })}
      <Panel title="Availability" className="mb-8"><ActionForm action={setAvailability} className="flex flex-wrap items-end gap-3"><div className="flex-1"><Select label="I am" name="courierStatus" defaultValue={user.courierStatus} options={[{ value: "available", label: "Available" }, { value: "on_break", label: "On a break" }, { value: "off_duty", label: "Off duty" }]} /></div><Submit>Save</Submit></ActionForm></Panel>
      <Panel title="Finished" flush>{finished.length ? <ul>{finished.map(({ job, shipment }) => <li key={job.id} className="flex justify-between gap-4 border-b border-sand p-4 last:border-0"><span><span className="code">{shipment.trackingNumber}</span><span className="block text-sm text-muted">{job.type === "pickup" ? "Pickup" : "Delivery"}, {formatDateTime(job.completedAt ?? job.createdAt)}</span></span><Status value={job.status} /></li>)}</ul> : <Empty title="No finished jobs yet" />}</Panel>
    </div>
  );
}
