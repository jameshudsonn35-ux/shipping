import type { Metadata } from "next";
import { BookingWizard } from "@/components/booking";
import { PageHead } from "@/components/ui";
import { requirePermission } from "@/lib/auth";
import { bookingData } from "@/lib/booking-data";

export const metadata: Metadata = { title: "Create shipment" };

export default async function NewShipment() {
  await requirePermission("shipments.manage");
  return <><PageHead title="Create a shipment" intro="Book on behalf of an existing customer." back={{ href: "/admin/shipments", label: "Shipments" }} /><BookingWizard {...await bookingData()} addresses={[]} profile={{}} staff /></>;
}
