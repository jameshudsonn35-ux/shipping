import Link from "next/link";
import { Check, FileText, Info } from "lucide-react";
import type { ShipmentDetail } from "@/lib/services/shipments";
import type { Viewer } from "@/lib/access";
import { getCountries } from "@/lib/services/platform";
import { outstandingCents } from "@/lib/services/payments";
import { formatDate, formatDateTime, humanise, maskEmail, maskName, maskPhone } from "@/lib/format";
import { formatMoney, fromCents } from "@/lib/money";
import { isException, routeMilestones, statusDescription, statusLabel } from "@/lib/status";
import { RouteMap } from "./maps";
import { LocalizedContent, LocalizedText } from "./localized-text";
import { Facts, Notice, Panel, Status } from "./ui";

const PHASES: [string, string[]][] = [
  ["Booked", ["shipment_created", "booking_confirmed", "awaiting_pickup"]],
  ["Collected", ["picked_up", "origin_facility", "origin_processing"]],
  ["In transit", ["export_customs", "departed_origin", "in_transit", "arrived_destination"]],
  ["Customs", ["import_customs", "customs_cleared"]],
  ["Delivery", ["local_facility", "out_for_delivery", "delivery_attempted", "ready_for_collection"]],
  ["Delivered", ["delivered"]],
];

/** Five or six phases at a glance; domestic routes have no transit or customs phase. */
export function ProgressRail({ status, resumeStatus, international }: { status: string; resumeStatus: string | null; international: boolean }) {
  const phases = PHASES.filter(([name]) => international || !["In transit", "Customs"].includes(name));
  const effective = isException(status) ? (resumeStatus ?? "awaiting_pickup") : status;
  const current = Math.max(0, phases.findIndex(([, keys]) => keys.includes(effective)));
  const held = isException(status);
  const done = status === "delivered";
  return (
    <LocalizedContent><ol className="flex" aria-label="Delivery progress">
      {phases.map(([name], index) => {
        const complete = index < current || done;
        const here = index === current && !done;
        return (
          <li key={name} className="relative flex-1" aria-current={here ? "step" : undefined}>
            {index > 0 && <span className={`absolute top-[9px] right-1/2 h-0.5 w-full ${complete || here ? "grow-x bg-ink" : "bg-sand"}`} style={{ animationDelay: `${index * 90}ms` }} aria-hidden="true" />}
            <span className={`relative z-10 mx-auto grid size-5 place-items-center rounded-full border-2 ${here ? "border-burnt bg-burnt" : complete ? "border-ink bg-ink" : "border-[#cfc5b5] bg-white"}`}>
              {complete && <Check className="size-3 text-cream" strokeWidth={3.5} aria-hidden="true" />}
              {here && <span className="size-1.5 rounded-full bg-white" />}
            </span>
            <span className={`mt-2 block px-0.5 text-center text-xs sm:text-sm ${here ? "font-bold" : complete ? "font-medium" : "text-muted"}`}>
              {name}
              {here && held && <span className="block font-medium text-burnt-deep">On hold</span>}
            </span>
          </li>
        );
      })}
    </ol></LocalizedContent>
  );
}

type TimelineEvent = { id: string; status: string; title: string; description: string; location: string; source: string; occurredAt: Date };

export function Timeline({ events, status, resumeStatus, international }: { events: TimelineEvent[]; status: string; resumeStatus: string | null; international: boolean }) {
  const ordered = [...events].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  const happened = ordered.map((event) => event.status);
  const milestones = routeMilestones(international, happened);
  const effective = isException(status) ? (resumeStatus ?? status) : status;
  const position = milestones.indexOf(effective);
  const stopped = ["cancelled", "return_to_sender", "under_investigation", "delivered"].includes(status);
  const upcoming = stopped ? [] : milestones.slice(position + 1).filter((key) => !happened.includes(key));
  return (
    <LocalizedContent><ol className="relative">
      {ordered.map((event, index) => {
        const latest = index === ordered.length - 1;
        const last = latest && !upcoming.length;
        return (
          <li key={event.id} className="relative grid grid-cols-[22px_1fr] gap-x-4 pb-7">
            {!last && <span className={`absolute top-5 bottom-0 left-[10px] w-0.5 ${latest ? "bg-[repeating-linear-gradient(#cfc5b5_0_4px,transparent_4px_9px)]" : "bg-ink"}`} aria-hidden="true" />}
            <span className={`relative z-10 mt-0.5 grid size-[22px] place-items-center rounded-full ${latest && status !== "delivered" ? "bg-burnt" : "bg-ink"}`} aria-hidden="true">
              {latest && status !== "delivered" ? <span className="size-2 rounded-full bg-white" /> : <Check className="size-3 text-cream" strokeWidth={3.5} />}
            </span>
            <div className="min-w-0 sm:flex sm:justify-between sm:gap-6">
              <div className="min-w-0">
                <p className={`font-display ${latest ? "text-lg font-bold" : "font-semibold"}`}>{event.title}</p>
                {event.description && <p className="mt-0.5 text-muted-deep">{event.description}</p>}
                {event.location && <p className="mt-0.5 text-sm font-medium">{event.location}</p>}
              </div>
              <div className="mt-1 shrink-0 text-sm text-muted-deep sm:mt-0.5 sm:text-right">
                <time dateTime={event.occurredAt.toISOString()}>{formatDateTime(event.occurredAt)}</time>
                {!["system", "staff", "courier", "finance"].includes(event.source) && <p><LocalizedText text="Reported by {{source}}" values={{ source: event.source }} /></p>}
              </div>
            </div>
          </li>
        );
      })}
      {upcoming.map((key, index) => (
        <li key={key} className="relative grid grid-cols-[22px_1fr] gap-x-4 pb-4 text-muted last:pb-0">
          {index < upcoming.length - 1 && <span className="absolute top-5 bottom-0 left-[10px] w-0.5 bg-[repeating-linear-gradient(#cfc5b5_0_4px,transparent_4px_9px)]" aria-hidden="true" />}
          <span className="relative z-10 mt-0.5 ml-[3px] size-4 rounded-full border-2 border-[#cfc5b5] bg-white" aria-hidden="true" />
          <span>{statusLabel(key)}<span className="sr-only"> (upcoming)</span></span>
        </li>
      ))}
    </ol></LocalizedContent>
  );
}

/** Outstanding charges. Calm, itemised, and with one clear action. */
export function PaymentDue({ detail }: { detail: ShipmentDetail }) {
  const due = detail.invoices.filter((invoice) => outstandingCents(invoice) > 0);
  if (!due.length || detail.shipment.status === "cancelled") return null;
  return (
    <LocalizedContent><div className="space-y-4">
      {due.map((invoice) => (
        <section key={invoice.id} className="rounded-card border border-burnt/40 border-l-4 border-l-burnt bg-white p-5 sm:p-6" aria-label="Payment required">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="max-w-xl">
              <h2 className="text-xl font-bold">{invoice.kind === "booking" ? "Pay to confirm this booking" : "A payment is due before delivery"}</h2>
              <p className="mt-1 text-muted-deep"><LocalizedText text="{{reason}}. Invoice {{number}}" values={{ reason: invoice.reason, number: invoice.number }} />{invoice.dueAt && <>, <LocalizedText text="due by {{date}}" values={{ date: formatDate(invoice.dueAt) }} /></>}.</p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-sm text-muted">Left to pay</p>
              <p className="code text-2xl">{formatMoney(fromCents(outstandingCents(invoice)), invoice.currency)}</p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-sand pt-4">
            <dl className="flex flex-wrap gap-x-7 gap-y-2 text-sm">
              <div><dt className="text-muted">Charges</dt><dd className="font-medium">{formatMoney(invoice.subtotal, invoice.currency)}</dd></div>
              <div><dt className="text-muted">Taxes and duties</dt><dd className="font-medium">{formatMoney(invoice.taxTotal, invoice.currency)}</dd></div>
              <div><dt className="text-muted">Already paid</dt><dd className="font-medium">{formatMoney(invoice.amountPaid, invoice.currency)}</dd></div>
            </dl>
            <Link href={`/pay/${invoice.publicToken}`} className="btn btn-accent w-full sm:w-auto">Pay now</Link>
          </div>
        </section>
      ))}
    </div></LocalizedContent>
  );
}

export async function ShipmentBody({ detail, viewer, documents = [] }: { detail: ShipmentDetail; viewer: Viewer; documents?: { id: string; name: string }[] }) {
  const { shipment, service, packages, events } = detail;
  const countries = await getCountries();
  const country = (code: string) => countries.find((item) => item.code === code)!;
  const origin = country(shipment.originCountry);
  const destination = country(shipment.destinationCountry);
  const international = shipment.originCountry !== shipment.destinationCountry;
  const full = viewer !== "public";
  const seesSenderContact = viewer === "staff" || viewer === "sender" || (viewer === "recipient" && shipment.shareSenderContact);
  const latest = events[0];
  const scans = [...events].reverse().filter((event) => event.lat !== null && event.lng !== null);
  const lastScan = scans[scans.length - 1];
  const { sender, recipient } = shipment;
  const pieces = packages.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <LocalizedContent><div className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
      <div className="grid min-w-0 gap-6">
        <Panel>
          <ProgressRail status={shipment.status} resumeStatus={shipment.resumeStatus} international={international} />
          {isException(shipment.status) && latest && (
            <p className="mt-5 flex gap-2.5 rounded-control bg-burnt-wash px-3.5 py-3"><Info className="mt-0.5 size-5 shrink-0 text-burnt" aria-hidden="true" /><span><strong>{statusLabel(shipment.status)}.</strong> {latest.description || statusDescription(shipment.status)}</span></p>
          )}
        </Panel>
        <Panel title="Tracking history"><Timeline events={events} status={shipment.status} resumeStatus={shipment.resumeStatus} international={international} /></Panel>
        <Panel title="Route" flush>
          <RouteMap
            origin={{ lat: origin.lat, lng: origin.lng, label: international ? origin.name : sender.city }}
            destination={{ lat: destination.lat, lng: destination.lng, label: international ? destination.name : recipient.city }}
            scans={scans.map((event) => ({ lat: event.lat!, lng: event.lng!, label: event.location }))}
            delivered={shipment.status === "delivered"}
          />
          <p className="px-5 py-4 text-sm text-muted-deep">
            {lastScan ? <><LocalizedText text="Last confirmed scan:" /> <strong className="text-ink">{lastScan.location}</strong>, {formatDateTime(lastScan.occurredAt)}. </> : <LocalizedText text="No facility scan yet." />}
            {" "}<LocalizedText text="Positions come from scans, not live GPS. Connecting lines are approximate; start and end points are shown at country level." />
          </p>
        </Panel>
      </div>

      <div className="grid min-w-0 gap-6">
        <Panel title="Shipment overview">
          <Facts
            items={[
              ["Reference", <span key="r" className="code">{shipment.reference}</span>],
              ["Service", service.name],
              ["Booked", formatDate(shipment.createdAt)],
              [shipment.deliveredAt ? "Delivered" : "Estimated delivery", shipment.deliveredAt ? formatDate(shipment.deliveredAt) : shipment.estimatedDelivery ? formatDate(shipment.estimatedDelivery) : "Set once confirmed"],
              ["From", `${sender.city}, ${origin.name}`],
              ["To", `${recipient.city}, ${destination.name}`],
              ["Last update", latest ? formatDateTime(latest.occurredAt) : "None yet"],
              ["Pickup", detail.pickup ? `${formatDate(detail.pickup.pickupDate)}, ${detail.pickup.window}` : "Drop-off"],
            ]}
          />
        </Panel>
        <Panel title="Recipient">
          <Facts
            columns={1}
            items={[
              ["Name", full ? recipient.fullName : maskName(recipient.fullName)],
              ["Address", full ? <>{recipient.businessName && <>{recipient.businessName}<br /></>}{recipient.line1}<br />{[recipient.city, recipient.region, recipient.postalCode].filter(Boolean).join(", ")}<br />{destination.name}</> : `${recipient.city}, ${destination.name}`],
              ["Phone", viewer === "staff" || viewer === "sender" ? recipient.phone : maskPhone(recipient.phone)],
              ["Delivery instructions", full ? shipment.deliveryInstructions : ""],
            ]}
          />
        </Panel>
        <Panel title="Sender">
          <Facts
            columns={1}
            items={[
              ["Name", sender.businessName || (full ? sender.fullName : maskName(sender.fullName))],
              ["Contact", full && sender.businessName ? sender.fullName : ""],
              ["Location", `${sender.city}, ${origin.name}`],
              ["Address", viewer === "staff" || viewer === "sender" ? `${sender.line1}, ${sender.postalCode ?? ""}` : ""],
              ["Phone", seesSenderContact ? sender.phone : maskPhone(sender.phone)],
              ["Email", seesSenderContact ? sender.email : maskEmail(sender.email)],
            ]}
          />
        </Panel>
        <Panel title="Package">
          <Facts
            items={[
              ["Contents", full ? packages[0]?.description : "Shown after you confirm who you are"],
              ["Type", shipment.packageCategory],
              ["Pieces", pieces],
              ["Total weight", `${Number(shipment.actualWeightKg)} kg`],
              ["Packaging", shipment.packagingType],
              ["Handling", shipment.specialHandling],
              ["Dimensions", packages.map((item) => `${Number(item.lengthCm)} × ${Number(item.widthCm)} × ${Number(item.heightCm)} cm`).join("; ")],
              ["Declared value", full ? formatMoney(shipment.declaredValue, shipment.currency) : ""],
            ]}
          />
        </Panel>
        {detail.proof && (
          <Panel title="Delivery confirmation">
            <Facts items={[["Delivered", formatDateTime(shipment.deliveredAt)], ["Place", detail.proof.location || recipient.city], ["Received by", full ? detail.proof.receivedBy : maskName(detail.proof.receivedBy)], ["Relationship", humanise(detail.proof.relationship)]]} />
            {full && detail.proof.signature && (
              <figure className="mt-5"><svg viewBox="0 0 400 150" className="w-full rounded-control border border-sand" role="img" aria-label="Signature"><path d={detail.proof.signature} fill="none" stroke="#191919" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg><figcaption className="mt-1 text-sm text-muted">Signature</figcaption></figure>
            )}
            {/* Private, access-controlled file: must bypass the shared image optimizer */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {full && detail.proof.photoFileId && <img src={`/api/files/${detail.proof.photoFileId}`} alt="Package at the place of delivery" className="mt-5 w-full rounded-control" loading="lazy" />}
          </Panel>
        )}
        {full && documents.length > 0 && (
          <Panel title="Documents">
            <ul className="space-y-2">{documents.map((file) => <li key={file.id}><a href={`/api/files/${file.id}`} className="link inline-flex items-center gap-2" target="_blank"><FileText className="size-4" aria-hidden="true" />{file.name}</a></li>)}</ul>
          </Panel>
        )}
        {shipment.isDemo && <Notice>This is a demonstration record. No real package or payment exists.</Notice>}
      </div>
    </div></LocalizedContent>
  );
}

export function ShipmentHeading({ detail }: { detail: ShipmentDetail }) {
  const { shipment } = detail;
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="code break-all">{shipment.trackingNumber ?? shipment.reference}</span>
      <Status value={shipment.status} />
    </span>
  );
}
