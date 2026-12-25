import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { deleteAddress, saveAddress } from "@/app/actions/customer";
import { ActionForm, Input, Select, Submit } from "@/components/form";
import { LocalizedText } from "@/components/localized-text";
import { Empty, PageHead, Panel } from "@/components/ui";
import { db } from "@/db";
import { addresses } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { humanise } from "@/lib/format";
import { getCountries } from "@/lib/services/platform";

export const metadata: Metadata = { title: "Saved addresses" };

export default async function AddressesPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const [{ edit }, user, countries] = await Promise.all([searchParams, requireUser(), getCountries()]);
  const rows = await db.select().from(addresses).where(and(eq(addresses.userId, user.id))).orderBy(asc(addresses.label));
  const current = rows.find((row) => row.id === edit);
  return (
    <>
      <PageHead title="Saved addresses" intro="Pick these while booking instead of typing them again." />
      <div className="grid items-start gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel flush>
          {rows.length ? <ul>{rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-start justify-between gap-4 border-b border-sand p-5 last:border-0">
              <div><p className="font-display text-lg font-bold">{row.label} <span className="font-sans text-sm font-normal text-muted">{humanise(row.type)}</span></p><p>{row.fullName}{row.businessName && `, ${row.businessName}`}</p><p className="text-muted-deep">{row.line1}, {[row.city, row.postalCode, countries.find((country) => country.code === row.countryCode)?.name].filter(Boolean).join(", ")}</p></div>
              <div className="flex items-start gap-3"><Link href={`/dashboard/addresses?edit=${row.id}`} className="btn btn-line btn-sm">Edit</Link><ActionForm action={deleteAddress} confirm={{ text: "Remove {{label}}?", values: { label: row.label } }} quiet className=""><input type="hidden" name="addressId" value={row.id} /><Submit className="btn btn-line btn-sm">Remove</Submit></ActionForm></div>
            </li>
          ))}</ul> : <Empty title="No addresses saved">Add the people and places you ship to most.</Empty>}
        </Panel>
        <Panel title={current ? <LocalizedText text="Edit {{label}}" values={{ label: current.label }} /> : "Add an address"}>
          <ActionForm key={current?.id ?? `new-${rows.length}`} action={saveAddress}>
            <input type="hidden" name="addressId" value={current?.id ?? ""} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Label" name="label" placeholder="For example Studio" defaultValue={current?.label} />
              <Select label="Type" name="type" options={[{ value: "recipient", label: "Recipient" }, { value: "sender", label: "Sender" }, { value: "home", label: "Home" }, { value: "office", label: "Office" }]} defaultValue={current?.type ?? "recipient"} />
              <Input label="Full name" name="fullName" defaultValue={current?.fullName} />
              <Input label="Business (optional)" name="businessName" defaultValue={current?.businessName} />
              <Input label="Email (optional)" name="email" type="email" defaultValue={current?.email} />
              <Input label="Phone" name="phone" type="tel" defaultValue={current?.phone} />
              <Input wide label="Street address" name="line1" defaultValue={current?.line1} />
              <Input label="City" name="city" defaultValue={current?.city} />
              <Input label="Postal code" name="postalCode" defaultValue={current?.postalCode} />
              <Input label="State or region (optional)" name="region" defaultValue={current?.region} />
              <Select label="Country" name="countryCode" placeholder="Choose a country" options={countries.map((country) => ({ value: country.code, label: country.name }))} defaultValue={current?.countryCode ?? ""} />
            </div>
            <div className="flex gap-3"><Submit>Save address</Submit>{current && <Link href="/dashboard/addresses" className="btn btn-line">Cancel</Link>}</div>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
