import type { ReactNode } from "react";
import type { Invoice, Shipment } from "@/db/schema";
import { getSettings } from "@/lib/services/platform";
import { Logo } from "./ui";
import { LocalizedText } from "./localized-text";

export async function DocumentSheet({ title, number, shipment, invoice, children }: { title: string; number: string; shipment: Shipment; invoice: Invoice; children: ReactNode }) {
  const settings = await getSettings();
  const payer = invoice.billTo === "recipient" ? shipment.recipient : shipment.sender;
  return (
    <article className="border border-sand bg-white p-6 sm:p-12 print:border-0 print:p-0">
      <header className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-ink pb-6">
        <Logo />
        <div className="text-right"><h1 className="text-2xl font-bold">{title}</h1><p className="code mt-1">{number}</p></div>
      </header>
      {shipment.isDemo && <p className="mt-5 bg-burnt-wash px-3 py-2 text-sm font-medium"><LocalizedText text="Demonstration document. It has no financial value." /></p>}
      <div className="grid gap-6 py-8 sm:grid-cols-2">
        <div><p className="text-sm text-muted"><LocalizedText text="From" /></p><p className="font-semibold">{settings["company.name"]}</p><p className="text-[15px]">{settings["company.address"]}<br />{settings["company.email"]}</p></div>
        <div><p className="text-sm text-muted"><LocalizedText text="Billed to" /></p><p className="font-semibold">{payer.businessName || payer.fullName}</p><p className="text-[15px]">{payer.city}, {payer.countryCode}</p></div>
      </div>
      {children}
      <footer className="mt-12 border-t border-sand pt-4 text-sm text-muted-deep"><LocalizedText text="Questions? {{email}}, {{phone}}" values={{ email: settings["company.email"], phone: settings["company.phone"] }} /></footer>
    </article>
  );
}
