import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { locations } from "@/db/schema";
import { CoverageMap, RhumbLines } from "@/components/maps";
import { PageHero, Panel } from "@/components/ui";
import { coverage, mapCountries, ZONE_LABELS } from "@/lib/public-data";
import { LocalizedContent, LocalizedText } from "@/components/localized-text";

export const metadata: Metadata = { title: "Where we deliver", description: "Countries we collect from and deliver to, with the services available in each one." };

export default async function CoveragePage() {
  const [countries, places] = await Promise.all([coverage(), db.select().from(locations).where(eq(locations.active, true)).orderBy(asc(locations.city))]);
  const zones = [...new Set(countries.map((country) => country.zone))];
  return (
    <LocalizedContent><>
      <PageHero title="Where we deliver" intro="Every country here has an active route and price. If yours is missing, ask us before you pack." />
      <section className="relative overflow-hidden"><RhumbLines className="text-ink/[0.07]" /><div className="wrap relative"><CoverageMap countries={mapCountries(countries)} /></div></section>
      <section className="wrap space-y-6 py-14">
        {zones.map((zone) => (
          <Panel key={zone} title={ZONE_LABELS[zone] ?? zone} flush>
            <table className="rtable">
              <thead><tr><th className="w-[24%]">Country</th><th className="w-[20%]">We offer</th><th>Services to this country</th></tr></thead>
              <tbody>
                {countries.filter((country) => country.zone === zone).map((country) => (
                  <tr key={country.code}>
                    <td data-label="Country" className="font-semibold">{country.name}</td>
                    <td data-label="We offer">{country.originEnabled && country.destinationEnabled ? "Pickup and delivery" : country.originEnabled ? "Pickup only" : "Delivery only"}</td>
                    <td data-label="Services"><span>{country.services.join(", ") || "On request"}{country.customsNotes && <span className="mt-1 block text-sm text-muted-deep">{country.customsNotes}</span>}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        ))}
        <Panel title="Drop-off counters">
          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {places.filter((place) => place.type !== "facility").map((place) => <li key={place.id}><p className="font-semibold">{place.name}</p><p className="text-muted-deep">{place.address}, {place.city}</p><p className="text-sm text-muted">{place.hours}</p></li>)}
          </ul>
        </Panel>
        <p className="text-muted-deep"><LocalizedText text="Sending somewhere else?" /> <Link href="/contact?category=Quote+request" className="link"><LocalizedText text="Ask about a new destination" /></Link></p>
      </section>
    </></LocalizedContent>
  );
}
