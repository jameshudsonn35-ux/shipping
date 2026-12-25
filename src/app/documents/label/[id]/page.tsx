import { notFound } from "next/navigation";
import bwipjs from "bwip-js/node";
import { LogoMark } from "@/components/ui";
import { can, requireUser, siteUrl } from "@/lib/auth";
import { countryName } from "@/lib/services/platform";
import { shipmentDetail } from "@/lib/services/shipments";

export const metadata = { title: "Shipping label" };

export default async function LabelDocument({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/documents/label/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const detail = await shipmentDetail({ id });
  if (!detail || (detail.shipment.userId !== user.id && !can(user, "shipments.view")) || !detail.shipment.trackingNumber) notFound();
  const { shipment, service, packages } = detail;
  const code = shipment.trackingNumber!;
  const image = async (options: Parameters<typeof bwipjs.toBuffer>[0]) => `data:image/png;base64,${(await bwipjs.toBuffer(options)).toString("base64")}`;
  const [barcode, qr, from, to] = await Promise.all([
    image({ bcid: "code128", text: code, scale: 3, height: 16 }),
    image({ bcid: "qrcode", text: `${await siteUrl()}/track/${code}`, scale: 4 }),
    countryName(shipment.originCountry), countryName(shipment.destinationCountry),
  ]);
  const { sender, recipient } = shipment;
  return (
    <article className="mx-auto max-w-[440px] border-2 border-ink bg-white">
      <header className="flex items-center justify-between border-b-2 border-ink p-4"><span className="flex items-center gap-2 font-display text-lg font-bold"><LogoMark />Portolan</span><span className="font-display text-3xl font-bold">{shipment.originCountry}–{shipment.destinationCountry}</span></header>
      <div className="border-b border-ink p-4 text-sm"><p className="text-muted-deep">From</p><p className="font-medium">{sender.fullName}{sender.businessName && `, ${sender.businessName}`}</p><p>{sender.line1}, {sender.city} {sender.postalCode}, {from}</p></div>
      <div className="border-b-2 border-ink p-4"><p className="text-sm text-muted-deep">To</p><p className="text-xl font-bold">{recipient.fullName}</p>{recipient.businessName && <p>{recipient.businessName}</p>}<p className="text-lg">{recipient.line1}<br />{recipient.city} {recipient.region} {recipient.postalCode}<br /><strong>{to}</strong></p><p className="text-sm">{recipient.phone}</p></div>
      <div className="flex items-center justify-between gap-4 border-b border-ink p-4 text-sm"><dl className="space-y-1"><div><dt className="inline text-muted-deep">Service </dt><dd className="inline font-bold">{service.name}</dd></div><div><dt className="inline text-muted-deep">Pieces </dt><dd className="inline font-bold">{packages.reduce((sum, item) => sum + item.quantity, 0)}</dd></div><div><dt className="inline text-muted-deep">Weight </dt><dd className="inline font-bold">{Number(shipment.actualWeightKg)} kg</dd></div>{shipment.specialHandling && <div className="font-bold">{shipment.specialHandling}</div>}</dl>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="QR code linking to the tracking page" className="size-24" />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="p-4 text-center"><img src={barcode} alt={`Barcode for ${code}`} className="mx-auto h-20 w-full object-contain" /><p className="code mt-2 text-lg">{code}</p>{shipment.isDemo && <p className="text-sm font-medium">Demonstration label, not valid for transport</p>}</div>
    </article>
  );
}
