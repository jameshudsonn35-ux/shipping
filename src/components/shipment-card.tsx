import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Shipment } from "@/db/schema";
import { formatDate, humanise } from "@/lib/format";
import { LocalizedText } from "./localized-text";
import { Status } from "./ui";

export function ShipmentCard({ shipment, service, href }: { shipment: Shipment; service: string; href: string }) {
  return (
    <article className="grid gap-4 border-b border-sand p-5 last:border-b-0 md:grid-cols-[1.15fr_1.5fr_1fr_auto] md:items-center md:gap-6">
      <div className="min-w-0"><p className="code">{shipment.trackingNumber ?? shipment.reference}</p><p className="text-sm text-muted">{shipment.trackingNumber ? service : <LocalizedText text="Tracking number follows payment" />}{shipment.isDemo && <>, <LocalizedText text="demonstration" /></>}</p></div>
      <div className="min-w-0"><p className="flex flex-wrap items-center gap-x-2 font-medium">{shipment.sender.city}<ArrowRight className="size-4 text-burnt" aria-label="to" />{shipment.recipient.city}</p><p className="truncate text-sm text-muted"><LocalizedText text="To {{name}}. Booked {{date}}" values={{ name: shipment.recipient.fullName, date: formatDate(shipment.createdAt) }} /></p></div>
      <div className="space-y-1.5"><Status value={shipment.status} /><p className="text-sm text-muted">{shipment.deliveredAt ? <LocalizedText text="Delivered {{date}}" values={{ date: formatDate(shipment.deliveredAt) }} /> : shipment.estimatedDelivery ? <LocalizedText text="Expected {{date}}" values={{ date: formatDate(shipment.estimatedDelivery) }} /> : <LocalizedText text="No date yet" />}. {humanise(shipment.financialStatus)}</p></div>
      <Link href={href} className="btn btn-line btn-sm"><LocalizedText text="View details" /></Link>
    </article>
  );
}
