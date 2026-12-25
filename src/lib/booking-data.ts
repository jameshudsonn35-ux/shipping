import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { locations } from "@/db/schema";
import { countryOptions, currencyOptions } from "./public-data";

export async function bookingData() {
  const [countries, currencies, dropoffs] = await Promise.all([
    countryOptions(),
    currencyOptions(),
    db.select({ id: locations.id, name: locations.name, city: locations.city, address: locations.address, hours: locations.hours, countryCode: locations.countryCode }).from(locations).where(and(eq(locations.active, true), eq(locations.type, "dropoff"))).orderBy(asc(locations.city)),
  ]);
  return { countries, currencies, dropoffs };
}
