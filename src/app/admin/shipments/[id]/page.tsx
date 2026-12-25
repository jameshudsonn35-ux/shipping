import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { addCharge, assignJob, cancelCharge, connectCarrier, editShipment, resolveDeliveryRequest, syncCarrier, uploadDocument } from "@/app/actions/staff";
import { ActionForm, Checkbox, Input, Select, Submit, Textarea } from "@/components/form";
import { ShipmentBody, ShipmentHeading } from "@/components/shipment-view";
import { StatusForm } from "@/components/status-form";
import { Notice, PageHead, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { auditLogs, carriers, carrierShipments, deliveryRequests, files, locations, shipmentAssignments, users } from "@/db/schema";
import { can, requirePermission } from "@/lib/auth";
import { formatDate, formatDateTime, humanise } from "@/lib/format";
import { formatMoney, fromCents, toCents } from "@/lib/money";
import { outstandingCents } from "@/lib/services/payments";
import { estimateImport } from "@/lib/services/pricing";
import { isInternational, shipmentDetail } from "@/lib/services/shipments";
import { allowedTransitions } from "@/lib/status";

export const metadata: Metadata = { title: "Shipment" };

export default async function AdminShipment({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requirePermission("shipments.view")]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const detail = await shipmentDetail({ id });
  if (!detail) notFound();
  const { shipment } = detail;
  const international = isInternational(shipment);
  const [places, couriers, assignments, documents, requests, [carrier], carrierRows, history, [owner], duties] = await Promise.all([
    db.select().from(locations).where(eq(locations.active, true)).orderBy(asc(locations.name)),
    db.select().from(users).where(and(eq(users.role, "courier"), eq(users.status, "active"))).orderBy(asc(users.firstName)),
    db.select({ job: shipmentAssignments, courier: users }).from(shipmentAssignments).innerJoin(users, eq(users.id, shipmentAssignments.courierId)).where(eq(shipmentAssignments.shipmentId, id)).orderBy(desc(shipmentAssignments.createdAt)),
    db.select({ id: files.id, name: files.name }).from(files).where(and(eq(files.shipmentId, id), eq(files.kind, "document"))),
    db.select().from(deliveryRequests).where(and(eq(deliveryRequests.shipmentId, id), eq(deliveryRequests.status, "open"))),
    db.select({ link: carrierShipments, carrier: carriers }).from(carrierShipments).innerJoin(carriers, eq(carriers.id, carrierShipments.carrierId)).where(eq(carrierShipments.shipmentId, id)),
    db.select().from(carriers).where(and(eq(carriers.enabled, true), ne(carriers.driver, "own"))),
    db.select().from(auditLogs).where(eq(auditLogs.entityId, id)).orderBy(desc(auditLogs.createdAt)).limit(15),
    shipment.userId ? db.select().from(users).where(eq(users.id, shipment.userId)) : Promise.resolve([]),
    international ? estimateImport(shipment.destinationCountry, shipment.packageCategory, toCents(shipment.declaredValue), toCents(shipment.shippingTotal), shipment.currency) : Promise.resolve([]),
  ]);
  const manage = can(user, "shipments.manage");
  const closed = ["delivered", "cancelled"].includes(shipment.status);
  const sum = (kinds: string[]) => { const total = duties.filter((line) => kinds.includes(line.kind)).reduce((value, line) => value + line.cents, 0); return total ? fromCents(total) : ""; };
  const options = places.map((place) => ({ value: place.id, label: `${place.name}, ${place.city}` }));

  return (
    <>
      <PageHead title={<ShipmentHeading detail={detail} />} back={{ href: "/admin/shipments", label: "Shipments" }} intro={owner && <>Booked by {can(user, "customers.view") ? <Link className="link" href={`/admin/customers/${owner.id}`}>{owner.firstName} {owner.lastName}</Link> : `${owner.firstName} ${owner.lastName}`}</>}>
        {shipment.trackingNumber && <><Link href={`/documents/label/${id}`} target="_blank" className="btn btn-ink">Print label</Link><Link href={`/track/${shipment.trackingNumber}`} target="_blank" className="btn btn-line">Public page</Link></>}
      </PageHead>
      {shipment.status === "shipment_created" && <div className="mb-6"><Notice tone="attention">Waiting for payment. The tracking number is issued automatically once the booking invoice is paid.</Notice></div>}
      {manage && requests.map((request) => (
        <div key={request.id} className="mb-6"><Notice tone="attention"><div className="flex flex-wrap items-center justify-between gap-4"><p><strong>The recipient asks for delivery on {formatDate(request.requestedDate)}.</strong> {request.note}</p><ActionForm action={resolveDeliveryRequest} className="flex gap-2"><input type="hidden" name="requestId" value={request.id} /><Submit name="decision" value="accept" className="btn btn-ink btn-sm">Confirm date</Submit><Submit name="decision" value="decline" className="btn btn-line btn-sm">Decline</Submit></ActionForm></div></Notice></div>
      ))}

      {manage && !closed && (
        <div className="mb-6 grid items-start gap-6 lg:grid-cols-2">
          <Panel title="Update status"><StatusForm key={shipment.status} shipmentId={id} transitions={allowedTransitions(shipment.status, shipment.resumeStatus, international)} places={options} /></Panel>
          <div className="grid gap-6">
            <Panel title="Courier">
              {assignments.length > 0 && <ul className="mb-5 space-y-2">{assignments.map(({ job, courier }) => <li key={job.id} className="flex justify-between gap-3"><span>{humanise(job.type)}: {courier.firstName} {courier.lastName}</span><Status value={job.status} /></li>)}</ul>}
              {couriers.length ? <ActionForm action={assignJob}>
                <input type="hidden" name="shipmentId" value={id} />
                <div className="grid gap-4 sm:grid-cols-2"><Select label="Job" name="type" defaultValue={shipment.status === "awaiting_pickup" ? "pickup" : "delivery"} options={[{ value: "pickup", label: "Pickup" }, { value: "delivery", label: "Delivery" }]} /><Select label="Courier" name="courierId" placeholder="Choose a courier" options={couriers.map((courier) => ({ value: courier.id, label: `${courier.firstName} ${courier.lastName} (${humanise(courier.courierStatus).toLowerCase()})` }))} /></div>
                <Input label="Note for the courier (optional)" name="note" /><Submit>Assign</Submit>
              </ActionForm> : <p className="text-muted-deep">Add a courier under Staff and roles first.</p>}
            </Panel>
            <Panel title="Partner carrier">
              {carrier && <div className="mb-5 space-y-3"><p><strong>{carrier.carrier.name}</strong> <span className="code">{carrier.link.carrierTrackingNumber}</span><span className="block text-sm text-muted">{carrier.link.lastSyncedAt ? `Last checked ${formatDateTime(carrier.link.lastSyncedAt)}` : "Not checked yet"}{carrier.link.lastError && `. ${carrier.link.lastError}`}</span></p><ActionForm action={syncCarrier}><input type="hidden" name="shipmentId" value={id} /><Submit className="btn btn-line btn-sm">Get new scans</Submit></ActionForm></div>}
              {carrierRows.length ? <ActionForm action={connectCarrier}><input type="hidden" name="shipmentId" value={id} /><div className="grid gap-4 sm:grid-cols-2"><Select label="Carrier" name="carrierId" placeholder="Choose a carrier" options={carrierRows.map((row) => ({ value: row.id, label: row.name }))} defaultValue={carrier?.carrier.id} /><Input label="Carrier tracking number" name="trackingNumber" /></div><Submit>{carrier ? "Switch carrier" : "Link carrier"}</Submit></ActionForm> : <p className="text-muted-deep">No partner carrier is enabled. This shipment runs on the company network.</p>}
            </Panel>
          </div>
        </div>
      )}

      <div className="mb-6 grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Invoices" flush>
          <ul>{detail.invoices.map((invoice) => <li key={invoice.id} className="border-b border-sand p-5 last:border-0"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold">{invoice.reason}</p><p className="text-sm text-muted"><Link className="link" target="_blank" href={`/documents/invoice/${invoice.publicToken}`}>{invoice.number}</Link>, billed to the {invoice.billTo}</p></div><div className="text-right"><p className="font-display font-bold">{formatMoney(invoice.total, invoice.currency)}</p><Status value={invoice.status} /></div></div>{can(user, "charges.manage") && invoice.kind === "charges" && invoice.status === "open" && <ActionForm action={cancelCharge} confirm={`Withdraw ${invoice.number}?`} className="mt-3"><input type="hidden" name="invoiceId" value={invoice.id} /><Submit className="btn btn-line btn-sm">Withdraw charge</Submit></ActionForm>}{outstandingCents(invoice) > 0 && Number(invoice.amountPaid) > 0 && <p className="mt-2 text-sm">Still due: {formatMoney(fromCents(outstandingCents(invoice)), invoice.currency)}</p>}</li>)}</ul>
        </Panel>
        {can(user, "charges.manage") && !closed && shipment.status !== "shipment_created" && (
          <Panel title={`Add a charge (${shipment.currency})`}>
            <ActionForm action={addCharge} reset>
              <input type="hidden" name="shipmentId" value={id} />
              <Input label="Reason shown to the payer" name="reason" defaultValue={duties.length ? "Import duty and tax" : ""} />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Input label="Import duty" name="duty" inputMode="decimal" defaultValue={sum(["import_duty", "customs"])} /><Input label="Import tax" name="tax" inputMode="decimal" defaultValue={sum(["vat", "local"])} /><Input label="Handling" name="handling" inputMode="decimal" /><Input label="Delivery" name="delivery" inputMode="decimal" /><Input label="Storage" name="storage" inputMode="decimal" /><Input label="Pay by (optional)" name="dueAt" type="date" />
              </div>
              {duties.length > 0 && <p className="text-sm text-muted-deep">Duty and tax are filled in from the rules for this country. Replace them with the amounts on the customs assessment.</p>}
              <Select label="Who pays" name="billTo" options={[{ value: "recipient", label: "Recipient" }, { value: "sender", label: "Sender" }]} />
              <Checkbox name="blocks" defaultChecked label="Hold delivery until this is paid" />
              <Submit>Add charge</Submit>
            </ActionForm>
          </Panel>
        )}
      </div>

      <ShipmentBody detail={detail} viewer="staff" documents={documents} />

      {manage && (
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
          {!closed && <Panel title="Edit delivery details">
            <ActionForm action={editShipment}>
              <input type="hidden" name="shipmentId" value={id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Recipient" name="fullName" defaultValue={shipment.recipient.fullName} /><Input label="Phone" name="phone" defaultValue={shipment.recipient.phone} /><Input wide label="Address" name="line1" defaultValue={shipment.recipient.line1} /><Input label="City" name="city" defaultValue={shipment.recipient.city} /><Input label="Postal code" name="postalCode" defaultValue={shipment.recipient.postalCode} /><Input label="State or region" name="region" defaultValue={shipment.recipient.region} /><Input label="Estimated delivery" name="estimatedDelivery" type="date" defaultValue={shipment.estimatedDelivery ?? ""} />
                <Select wide label="Collection point (optional)" name="collectionLocationId" placeholder="None" defaultValue={shipment.collectionLocationId ?? ""} options={places.filter((place) => place.countryCode === shipment.destinationCountry).map((place) => ({ value: place.id, label: `${place.name}, ${place.city}` }))} />
                <Textarea label="Delivery instructions" name="deliveryInstructions" rows={2} defaultValue={shipment.deliveryInstructions} />
              </div>
              <Submit>Save details</Submit>
            </ActionForm>
          </Panel>}
          <div className="grid gap-6">
            <Panel title="Add a document"><ActionForm action={uploadDocument} reset><input type="hidden" name="shipmentId" value={id} /><Input label="File" name="file" type="file" accept=".pdf,.png,.jpg,.jpeg" hint="PDF, JPG or PNG, up to 5 MB. The customer can see it." /><Submit>Upload</Submit></ActionForm></Panel>
            <Panel title="Change log">{history.length ? <ul className="space-y-3 text-[15px]">{history.map((entry) => <li key={entry.id}><p>{entry.detail || entry.action}</p><p className="text-sm text-muted">{entry.actorLabel}, {formatDateTime(entry.createdAt)}</p></li>)}</ul> : <p className="text-muted-deep">No changes yet.</p>}</Panel>
          </div>
        </div>
      )}
    </>
  );
}
