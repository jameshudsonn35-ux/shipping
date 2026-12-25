import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { MapPin, Phone } from "lucide-react";
import { completeDelivery, confirmPickup, recordAttempt, reportException, startDelivery } from "@/app/actions/courier";
import { ActionForm, Checkbox, Input, Select, Submit, Textarea } from "@/components/form";
import { SignaturePad } from "@/components/signature-pad";
import { Facts, Notice, PageHead, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { shipmentAssignments } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { countryName } from "@/lib/services/platform";
import { blockingBalance, shipmentDetail } from "@/lib/services/shipments";

export const metadata: Metadata = { title: "Job" };

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requirePermission("courier.work")]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [job] = await db.select().from(shipmentAssignments).where(and(eq(shipmentAssignments.id, id), eq(shipmentAssignments.courierId, user.id), eq(shipmentAssignments.status, "assigned")));
  if (!job) notFound();
  const detail = (await shipmentDetail({ id: job.shipmentId }))!;
  const { shipment, packages, pickup } = detail;
  const isPickup = job.type === "pickup";
  const stop = isPickup ? shipment.sender : shipment.recipient;
  const held = !isPickup && (await blockingBalance(db, shipment.id)) > 0;
  const address = `${stop.line1}, ${stop.city} ${stop.postalCode ?? ""}, ${await countryName(stop.countryCode)}`;
  const out = shipment.status === "out_for_delivery";
  const hidden = <><input type="hidden" name="assignmentId" value={id} /><input type="hidden" name="jobType" value={job.type} /></>;
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHead title={stop.fullName} intro={<span className="flex flex-wrap items-center gap-3"><span className="code text-ink">{shipment.trackingNumber}</span><Status value={shipment.status} /></span>} back={{ href: "/courier", label: "My jobs" }} />
      <Panel>
        <p className="text-lg font-medium">{stop.businessName && <>{stop.businessName}<br /></>}{address}</p>
        {isPickup && pickup && <p className="mt-2 font-semibold">{formatDate(pickup.pickupDate)}, {pickup.window}</p>}
        <div className="mt-4 grid grid-cols-2 gap-3"><a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer" className="btn btn-line"><MapPin className="size-4" aria-hidden="true" />Map</a><a href={`tel:${stop.phone.replace(/[^+\d]/g, "")}`} className="btn btn-line"><Phone className="size-4" aria-hidden="true" />Call</a></div>
        {(job.note || (!isPickup && shipment.deliveryInstructions)) && <p className="mt-4 rounded-control bg-burnt-wash p-3.5 font-medium">{[!isPickup && shipment.deliveryInstructions, job.note].filter(Boolean).join(" ")}</p>}
      </Panel>
      <Panel title="Package"><Facts items={[["Pieces", packages.reduce((sum, item) => sum + item.quantity, 0)], ["Weight", `${Number(shipment.actualWeightKg)} kg`], ["Packaging", shipment.packagingType], ["Handling", shipment.specialHandling || "Standard"], ...(isPickup ? ([["Contents", packages[0]?.description]] as [string, string][]) : [])]} /></Panel>

      {isPickup && <Panel title="Confirm pickup"><ActionForm action={confirmPickup}>{hidden}<Checkbox name="checked" label="The package matches the booking, is sealed, and shows no prohibited contents" /><Input label="Note (optional)" name="note" /><Submit className="btn btn-accent min-h-[52px] w-full text-base">Package collected</Submit></ActionForm></Panel>}
      {!isPickup && held && <Notice tone="attention">Do not deliver yet. A charge on this shipment is still unpaid.</Notice>}
      {!isPickup && !held && !out && <Panel title="Start"><ActionForm action={startDelivery}>{hidden}<Submit className="btn btn-accent min-h-[52px] w-full text-base">Out for delivery</Submit></ActionForm></Panel>}
      {!isPickup && out && (
        <>
          <Panel title="Complete delivery">
            <ActionForm action={completeDelivery} className="space-y-5">{hidden}
              <Input label="Received by" name="receivedBy" autoComplete="off" />
              <Select label="Who is that?" name="relationship" options={[{ value: "recipient", label: "The recipient" }, { value: "family", label: "Family member" }, { value: "colleague", label: "Colleague" }, { value: "neighbour", label: "Neighbour" }, { value: "reception", label: "Reception" }]} />
              <SignaturePad />
              <Input label="Photo" name="photo" type="file" accept="image/jpeg,image/png" capture="environment" hint="A signature or a photo is required. JPG or PNG, up to 5 MB." />
              <Checkbox name="confirmed" label="I handed over the package" />
              <Submit className="btn btn-accent min-h-[52px] w-full text-base">Mark as delivered</Submit>
            </ActionForm>
          </Panel>
          <Panel title="Could not deliver?"><ActionForm action={recordAttempt}>{hidden}<Select label="Reason" name="reason" placeholder="Choose a reason" options={["Nobody was home", "The business was closed", "The recipient refused the package", "Access was not possible"]} /><Input label="Note (optional)" name="note" /><Submit className="btn btn-line w-full">Record attempt</Submit></ActionForm></Panel>
        </>
      )}
      <Panel title="Report a problem"><ActionForm action={reportException} reset>{hidden}<Select label="What went wrong?" name="status" placeholder="Choose a problem" options={[{ value: "address_issue", label: "The address is wrong or incomplete" }, { value: "delayed", label: "I am running late or cannot get there" }]} /><Textarea label="Details" name="note" rows={2} /><Submit className="btn btn-line w-full">Report to operations</Submit></ActionForm></Panel>
    </div>
  );
}
