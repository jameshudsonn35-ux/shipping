import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { BookingWizard } from "@/components/booking";
import { LocalizedText } from "@/components/localized-text";
import { PageHead } from "@/components/ui";
import { db } from "@/db";
import { addresses, shipmentPackages, shipments } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { bookingData } from "@/lib/booking-data";

export const metadata: Metadata = { title: "Book a shipment" };

export default async function BookPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const [{ from }, user] = await Promise.all([searchParams, requireUser("/dashboard/book")]);
  const [data, saved] = await Promise.all([bookingData(), db.select().from(addresses).where(eq(addresses.userId, user.id))]);
  const [previous] = from && /^[0-9a-f-]{36}$/i.test(from) ? await db.select().from(shipments).where(and(eq(shipments.id, from), eq(shipments.userId, user.id))) : [];
  const items = previous ? await db.select().from(shipmentPackages).where(eq(shipmentPackages.shipmentId, previous.id)) : [];
  const number = (value: string) => String(Number(value));
  return (
    <>
      <PageHead title="Book a shipment" intro={previous ? <LocalizedText text="Copied from {{reference}}. Check the details before you confirm." values={{ reference: previous.reference }} /> : undefined} />
      <BookingWizard
        {...data}
        addresses={saved.map(({ userId: _userId, createdAt: _createdAt, ...address }) => address)}
        profile={{ fullName: `${user.firstName} ${user.lastName}`, businessName: user.businessName ?? "", email: user.email, phone: user.phone, countryCode: data.countries.some((country) => country.code === user.countryCode && country.origin) ? user.countryCode! : "" }}
        onAccount={user.billingTerms === "account"}
        rebook={previous ? { sender: previous.sender, recipient: previous.recipient, description: items[0]?.description ?? "", category: previous.packageCategory, packagingType: previous.packagingType, items: items.map((item) => ({ quantity: String(item.quantity), weightKg: number(item.weightKg), lengthCm: number(item.lengthCm), widthCm: number(item.widthCm), heightCm: number(item.heightCm) })) } : undefined}
      />
    </>
  );
}
