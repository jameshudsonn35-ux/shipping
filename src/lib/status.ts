/** Internal shipment status system. Carrier statuses are always mapped onto these keys. */

export const MILESTONES = [
  ["shipment_created", "Shipment created", "The booking has been recorded and is waiting for confirmation."],
  ["booking_confirmed", "Booking confirmed", "The booking is confirmed and a tracking number has been issued."],
  ["awaiting_pickup", "Awaiting package pickup", "The package is due to be collected or handed over."],
  ["picked_up", "Package picked up", "The package is in our care."],
  ["origin_facility", "Arrived at origin facility", "The package has reached the origin facility."],
  ["origin_processing", "Processing at origin facility", "The package is being sorted and documented."],
  ["export_customs", "Export customs processing", "Export documents are being reviewed."],
  ["departed_origin", "Departed origin country", "The package has left the origin country."],
  ["in_transit", "In international transit", "The package is travelling to the destination country."],
  ["arrived_destination", "Arrived at destination country", "The package has reached the destination country."],
  ["import_customs", "Import customs processing", "The destination customs authority is reviewing the package."],
  ["customs_cleared", "Customs clearance completed", "The package has been released by customs."],
  ["local_facility", "Arrived at local delivery facility", "The package is at the facility closest to the delivery address."],
  ["out_for_delivery", "Out for delivery", "A courier is on the way with the package."],
  ["delivery_attempted", "Delivery attempted", "A delivery was attempted but could not be completed."],
  ["ready_for_collection", "Ready for collection", "The package can be collected from the collection point."],
  ["delivered", "Successfully delivered", "The package has been delivered."],
] as const;

export const EXCEPTIONS = [
  ["delayed", "Shipment delayed", "The shipment is moving later than planned."],
  ["customs_hold", "Customs hold", "Customs needs more time or information before releasing the package."],
  ["payment_required", "Payment required", "A charge must be paid before the shipment can continue."],
  ["address_issue", "Address issue", "The delivery address needs to be corrected or confirmed."],
  ["delivery_rescheduled", "Delivery rescheduled", "Delivery has been moved to another date."],
  ["return_to_sender", "Return to sender", "The package is being returned to the sender."],
  ["cancelled", "Shipment cancelled", "The shipment has been cancelled."],
  ["under_investigation", "Under investigation", "The package cannot be located and is being investigated."],
] as const;

export type Status = (typeof MILESTONES)[number][0] | (typeof EXCEPTIONS)[number][0];

const ALL = [...MILESTONES, ...EXCEPTIONS] as readonly (readonly [string, string, string])[];
const META = new Map(ALL.map(([key, label, description]) => [key, { label, description }]));

export const STATUS_KEYS = ALL.map(([key]) => key);
export const isException = (status: string) => EXCEPTIONS.some(([key]) => key === status);
export const isStatus = (value: string): value is Status => META.has(value);
export const statusLabel = (status: string) => META.get(status)?.label ?? status;
export const statusDescription = (status: string) => META.get(status)?.description ?? "";

const INTERNATIONAL_ONLY = new Set([
  "export_customs",
  "departed_origin",
  "in_transit",
  "arrived_destination",
  "import_customs",
  "customs_cleared",
]);
/** Shown on the timeline only when they actually happened. */
const CONDITIONAL = new Set(["delivery_attempted", "ready_for_collection"]);

/** Milestones relevant for this shipment's real route. */
export function routeMilestones(isInternational: boolean, happened: string[] = []): string[] {
  return MILESTONES.map(([key]) => key as string).filter((key) => {
    if (!isInternational && INTERNATIONAL_ONLY.has(key)) return false;
    if (CONDITIONAL.has(key)) return happened.includes(key);
    return true;
  });
}

export const TERMINAL = new Set(["delivered", "cancelled"]);
const milestoneIndex = (status: string) => MILESTONES.findIndex(([key]) => key === status);

/** Validates a transition on the server. Returns the list of statuses staff may move to. */
export function allowedTransitions(current: string, resumeStatus: string | null, isInternational: boolean): string[] {
  if (TERMINAL.has(current)) return [];
  // A booking only becomes confirmed through payment or approved billing terms.
  if (current === "shipment_created") return ["cancelled"];
  if (current === "return_to_sender") return ["cancelled", "under_investigation"];

  const reached = milestoneIndex(isException(current) ? (resumeStatus ?? "booking_confirmed") : current);
  const inclusive = isException(current);
  const milestones = MILESTONES.map(([key]) => key as string).filter((key, index) => {
    if (!isInternational && INTERNATIONAL_ONLY.has(key)) return false;
    // After an attempt the package can go out again.
    if (key === "out_for_delivery" && (current === "delivery_attempted" || current === "ready_for_collection")) return true;
    return inclusive ? index >= reached : index > reached;
  });
  const exceptions = EXCEPTIONS.map(([key]) => key as string).filter((key) => {
    if (key === current) return false;
    // payment_required is set by raising a charge, never by hand.
    if (key === "payment_required") return false;
    if (key === "customs_hold" && !isInternational) return false;
    if (key === "cancelled") return reached <= milestoneIndex("origin_processing");
    return true;
  });
  return [...milestones, ...exceptions];
}

export const GROUPS: Record<string, string[]> = {
  pending: ["shipment_created", "booking_confirmed", "awaiting_pickup"],
  processing: ["picked_up", "origin_facility", "origin_processing", "export_customs"],
  in_transit: ["departed_origin", "in_transit", "arrived_destination", "import_customs", "customs_cleared", "local_facility", "delayed", "customs_hold"],
  out_for_delivery: ["out_for_delivery", "delivery_attempted", "ready_for_collection", "delivery_rescheduled"],
  delivered: ["delivered"],
  cancelled: ["cancelled", "return_to_sender"],
  payment_required: ["payment_required"],
};

export const GROUP_LABELS: Record<string, string> = {
  pending: "Pending",
  processing: "Processing",
  in_transit: "In transit",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  payment_required: "Payment required",
};

export type Tone = "neutral" | "active" | "attention" | "done" | "stopped";
export function statusTone(status: string): Tone {
  if (["delivered", "paid", "completed", "sent", "resolved", "active", "healthy"].includes(status)) return "done";
  if (["cancelled", "failed", "expired", "void", "suspended", "closed", "rejected", "unhealthy"].includes(status)) return "stopped";
  if (["payment_required", "customs_hold", "address_issue", "delayed", "delivery_attempted", "under_investigation", "awaiting_verification", "partial", "partially_paid", "overdue", "not_configured", "urgent", "high"].includes(status)) return "attention";
  if (["shipment_created", "requested", "pending", "unpaid", "queued", "unknown", "low", "normal"].includes(status)) return "neutral";
  return "active";
}

export const PACKAGE_CATEGORIES = ["Documents", "Clothing and textiles", "Electronics", "Books and media", "Homeware", "Cosmetics", "Food (non-perishable)", "Machine parts", "Gifts", "Commercial samples", "Other"];
export const PACKAGING_TYPES = ["Envelope", "Cardboard box", "Padded mailer", "Tube", "Wooden crate", "Pallet", "Suitcase"];
export const HANDLING_OPTIONS = ["Fragile", "Keep upright", "Keep dry", "Do not stack"];
export const PICKUP_WINDOWS = ["09:00 – 12:00", "12:00 – 15:00", "15:00 – 18:00"];
export const TICKET_CATEGORIES = ["Tracking", "Booking", "Payment", "Customs", "Delivery", "Business account", "Partnership", "Quote request", "Other"];
