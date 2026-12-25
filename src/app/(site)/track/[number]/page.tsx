import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { ShieldCheck } from "lucide-react";
import { db } from "@/db";
import { locations } from "@/db/schema";
import { confirmIdentity, requestDeliveryChange } from "@/app/actions/public";
import { ActionForm, Input, Submit, Textarea } from "@/components/form";
import { PrintButton } from "@/components/print-button";
import { PaymentDue, ShipmentBody, ShipmentHeading } from "@/components/shipment-view";
import { TrackForm } from "@/components/track-form";
import { Notice, Panel } from "@/components/ui";
import { LocalizedContent, LocalizedText } from "@/components/localized-text";
import { viewerFor } from "@/lib/access";
import { allowRequest, clientIp, getUser } from "@/lib/auth";
import { normaliseTracking, TRACKING_PATTERN } from "@/lib/crypto";
import { formatDateTime, isoDay } from "@/lib/format";
import { shipmentDetail } from "@/lib/services/shipments";

export const metadata: Metadata = { title: "Shipment tracking", robots: { index: false, follow: false } };

export default async function TrackingPage({ params }: { params: Promise<{ number: string }> }) {
  const number = normaliseTracking((await params).number).slice(0, 20);
  const allowed = await allowRequest(`trackpage:${await clientIp()}`, 90, 300);
  const detail = allowed && TRACKING_PATTERN.test(number) ? await shipmentDetail({ trackingNumber: number }) : null;

  if (!detail) {
    return (
      <LocalizedContent><section className="wrap min-h-[60vh] py-16 sm:py-24">
        <h1 className="text-4xl font-bold sm:text-5xl"><LocalizedText text={allowed ? "We could not find this shipment" : "Too many searches"} /></h1>
        <p className="mt-4 max-w-xl text-lg text-muted-deep">{allowed ? <LocalizedText text="Check the number for a missing or swapped character. New bookings appear once payment is verified." /> : <LocalizedText text="Wait a few minutes, then try again." />}</p>
        <div className="panel mt-8 max-w-3xl p-5 sm:p-7"><TrackForm initial={number} /></div>
        <p className="mt-6"><LocalizedText text="Still missing?" /> <Link className="link" href="/contact?category=Tracking"><LocalizedText text="Contact support" /></Link></p>
      </section></LocalizedContent>
    );
  }

  const { shipment } = detail;
  const viewer = await viewerFor(shipment, await getUser());
  const [collection] = shipment.collectionLocationId ? await db.select().from(locations).where(eq(locations.id, shipment.collectionLocationId)) : [];
  const editable = !["out_for_delivery", "delivered", "cancelled", "return_to_sender"].includes(shipment.status);

  return (
    <LocalizedContent><div className="wrap pt-10 pb-20 sm:pt-14">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="text-3xl leading-tight font-bold sm:text-5xl"><ShipmentHeading detail={detail} /></h1>
          <p className="mt-3 text-muted-deep"><LocalizedText text="{{origin}} to {{destination}}. Updated {{date}}." values={{ origin: shipment.sender.city, destination: shipment.recipient.city, date: formatDateTime(detail.events[0]?.occurredAt) }} /></p>
        </div>
        <div className="no-print flex flex-wrap gap-3">
          <PrintButton label="Print or save" />
          <Link href={`/contact?category=Tracking`} className="btn btn-line"><LocalizedText text="Contact support" /></Link>
        </div>
      </div>

      <div className="space-y-6">
        <PaymentDue detail={detail} />
        {collection && shipment.status === "ready_for_collection" && <Notice tone="done"><strong><LocalizedText text="Collect from {{name}}" values={{ name: collection.name }} /></strong>, <LocalizedText text="{{address}}, {{city}}. {{hours}} Bring a photo ID and the tracking number." values={{ address: collection.address, city: collection.city, hours: collection.hours }} /></Notice>}
        {viewer === "public" && (
          <section className="no-print panel grid gap-5 p-5 sm:p-6 lg:grid-cols-[1fr_1.2fr] lg:items-center" aria-label="Confirm who you are">
            <div className="flex gap-3.5"><ShieldCheck className="mt-0.5 size-6 shrink-0" strokeWidth={1.6} aria-hidden="true" /><div><h2 className="text-lg font-bold">Is this your package?</h2><p className="text-muted-deep">Some details are masked. Confirm that you are the sender or recipient to see them and manage the delivery.</p></div></div>
            <ActionForm action={confirmIdentity} quiet className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <input type="hidden" name="tracking" value={number} />
              <div className="flex-1"><Input label="Your email or postal code on this shipment" name="answer" autoComplete="off" /></div>
              <Submit className="btn btn-ink sm:mt-[27px]">Confirm</Submit>
            </ActionForm>
          </section>
        )}
        <ShipmentBody detail={detail} viewer={viewer} />
        {viewer !== "public" && editable && (
          <div className="no-print grid gap-6 lg:grid-cols-2">
            <Panel title="Instructions for the courier">
              <ActionForm action={requestDeliveryChange}>
                <input type="hidden" name="tracking" value={number} /><input type="hidden" name="type" value="instructions" />
                <Textarea label="Instructions" name="note" rows={3} maxLength={300} defaultValue={shipment.deliveryInstructions} />
                <Submit>Save instructions</Submit>
              </ActionForm>
            </Panel>
            <Panel title="Ask for another delivery date">
              <ActionForm action={requestDeliveryChange}>
                <input type="hidden" name="tracking" value={number} /><input type="hidden" name="type" value="reschedule" />
                <Input label="Preferred date" name="requestedDate" type="date" min={isoDay(1)} max={isoDay(30)} />
                <Input label="Note (optional)" name="note" maxLength={300} />
                <Submit>Send request</Submit>
              </ActionForm>
            </Panel>
          </div>
        )}
      </div>
    </div></LocalizedContent>
  );
}
