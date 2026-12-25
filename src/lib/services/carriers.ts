import { and, eq, isNull, lt, notInArray, or } from "drizzle-orm";
import { db } from "@/db";
import { carriers, carrierShipments, shipmentEvents, shipments } from "@/db/schema";
import { ActionError } from "@/lib/auth";
import { sha256 } from "@/lib/crypto";
import { allowedTransitions, statusLabel } from "@/lib/status";
import { audit, SYSTEM, type Actor } from "./platform";
import { changeStatus, isInternational } from "./shipments";

/**
 * Carrier abstraction. Each driver translates one provider's API into the platform's own
 * vocabulary. Adding a provider means adding a driver here; nothing else changes.
 */
export type CarrierScan = { status: string | null; description: string; location: string; occurredAt: Date };
export type Capability = "rates" | "booking" | "labels" | "tracking" | "pickup" | "cancellation";
export type CarrierDriver = {
  key: string;
  label: string;
  capabilities: Capability[];
  /** Suffixes appended to the carrier's credentials reference, e.g. DHL_API_KEY. */
  credentials: string[];
  track?: (trackingNumber: string, credential: (suffix: string) => string) => Promise<CarrierScan[]>;
  ping?: (credential: (suffix: string) => string) => Promise<void>;
};

async function request(url: string, init: RequestInit = {}, attempts = 3): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt));
    try {
      const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000), cache: "no-store" });
      if (response.status < 500 && response.status !== 429) return response;
      lastError = new Error(`Carrier returned ${response.status}`);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function json(response: Response) {
  if (!response.ok) throw new Error(`Carrier returned ${response.status}`);
  return response.json();
}

function guessStatus(text: string): string | null {
  const value = text.toLowerCase();
  const table: [RegExp, string][] = [
    [/out for delivery|with (the )?delivery courier/, "out_for_delivery"],
    [/deliver(y|ed).*(attempt|unsuccessful|exception)|attempted/, "delivery_attempted"],
    [/clearance (completed|processing complete)|released by customs|international shipment release/, "customs_cleared"],
    [/customs|clearance/, "import_customs"],
    [/ready for (collection|pickup)|available for pickup/, "ready_for_collection"],
    [/picked up|shipment picked|collected/, "picked_up"],
    [/delay/, "delayed"],
    [/departed|in transit|on (the|its) way/, "in_transit"],
    [/return(ed|ing)? to (sender|shipper)/, "return_to_sender"],
  ];
  return table.find(([pattern]) => pattern.test(value))?.[1] ?? null;
}

async function fedexToken(credential: (suffix: string) => string) {
  const body = await json(
    await request("https://apis.fedex.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: credential("CLIENT_ID"), client_secret: credential("CLIENT_SECRET") }),
    }),
  );
  return body.access_token as string;
}

async function upsToken(credential: (suffix: string) => string) {
  const body = await json(
    await request("https://onlinetools.ups.com/security/v1/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${Buffer.from(`${credential("CLIENT_ID")}:${credential("CLIENT_SECRET")}`).toString("base64")}` },
      body: new URLSearchParams({ grant_type: "client_credentials" }),
    }),
  );
  return body.access_token as string;
}

const place = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(", ");

export const DRIVERS: Record<string, CarrierDriver> = {
  own: { key: "own", label: "Company-operated network", capabilities: ["rates", "booking", "labels", "tracking", "pickup", "cancellation"], credentials: [] },
  dhl: {
    key: "dhl",
    label: "DHL (Shipment Tracking – Unified API)",
    capabilities: ["tracking"],
    credentials: ["API_KEY"],
    async track(trackingNumber, credential) {
      const body = await json(await request(`https://api-eu.dhl.com/track/shipments?trackingNumber=${encodeURIComponent(trackingNumber)}`, { headers: { "DHL-API-Key": credential("API_KEY") } }));
      type Event = { timestamp: string; description?: string; status?: string; statusCode?: string; location?: { address?: { addressLocality?: string; countryCode?: string } } };
      return ((body.shipments?.[0]?.events ?? []) as Event[]).map((event) => {
        const description = event.description ?? event.status ?? "Carrier update";
        return {
          status: event.statusCode === "delivered" ? "delivered" : guessStatus(description),
          description,
          location: place(event.location?.address?.addressLocality, event.location?.address?.countryCode),
          occurredAt: new Date(event.timestamp),
        };
      });
    },
  },
  fedex: {
    key: "fedex",
    label: "FedEx (Track API)",
    capabilities: ["tracking"],
    credentials: ["CLIENT_ID", "CLIENT_SECRET"],
    ping: async (credential) => void (await fedexToken(credential)),
    async track(trackingNumber, credential) {
      const token = await fedexToken(credential);
      const body = await json(
        await request("https://apis.fedex.com/track/v1/trackingnumbers", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-locale": "en_US" },
          body: JSON.stringify({ includeDetailedScans: true, trackingInfo: [{ trackingNumberInfo: { trackingNumber } }] }),
        }),
      );
      type Event = { date: string; eventDescription?: string; derivedStatusCode?: string; scanLocation?: { city?: string; countryCode?: string } };
      return ((body.output?.completeTrackResults?.[0]?.trackResults?.[0]?.scanEvents ?? []) as Event[]).map((event) => {
        const description = event.eventDescription ?? "Carrier update";
        return { status: event.derivedStatusCode === "DL" ? "delivered" : guessStatus(description), description, location: place(event.scanLocation?.city, event.scanLocation?.countryCode), occurredAt: new Date(event.date) };
      });
    },
  },
  ups: {
    key: "ups",
    label: "UPS (Tracking API)",
    capabilities: ["tracking"],
    credentials: ["CLIENT_ID", "CLIENT_SECRET"],
    ping: async (credential) => void (await upsToken(credential)),
    async track(trackingNumber, credential) {
      const token = await upsToken(credential);
      const body = await json(
        await request(`https://onlinetools.ups.com/api/track/v1/details/${encodeURIComponent(trackingNumber)}?locale=en_US`, {
          headers: { Authorization: `Bearer ${token}`, transId: crypto.randomUUID(), transactionSrc: "portolan" },
        }),
      );
      type Event = { gmtDate?: string; gmtTime?: string; date: string; time: string; status?: { type?: string; description?: string }; location?: { address?: { city?: string; countryCode?: string } } };
      return ((body.trackResponse?.shipment?.[0]?.package?.[0]?.activity ?? []) as Event[]).map((event) => {
        const day = (event.gmtDate ?? event.date).replace(/-/g, "");
        const time = (event.gmtTime ?? event.time).replace(/:/g, "").padEnd(6, "0");
        const description = event.status?.description?.trim() ?? "Carrier update";
        return {
          status: event.status?.type === "D" ? "delivered" : guessStatus(description),
          description,
          location: place(event.location?.address?.city, event.location?.address?.countryCode),
          occurredAt: new Date(`${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}T${time.slice(0, 2)}:${time.slice(2, 4)}:${time.slice(4, 6)}Z`),
        };
      });
    },
  },
  aramex: { key: "aramex", label: "Aramex (driver not implemented yet)", capabilities: [], credentials: ["USERNAME", "PASSWORD", "ACCOUNT_NUMBER"] },
};

type Carrier = typeof carriers.$inferSelect;
const credentialFor = (carrier: Carrier) => (suffix: string) => process.env[`${carrier.credentialsRef}_${suffix}`] ?? "";

export function missingCredentials(carrier: Carrier): string[] {
  const driver = DRIVERS[carrier.driver];
  return (driver?.credentials ?? []).map((suffix) => `${carrier.credentialsRef}_${suffix}`).filter((name) => !process.env[name]);
}

export async function checkCarrier(carrierId: string, actor: Actor) {
  const [carrier] = await db.select().from(carriers).where(eq(carriers.id, carrierId));
  if (!carrier) throw new ActionError("Carrier not found.");
  const driver = DRIVERS[carrier.driver];
  const missing = missingCredentials(carrier);
  let health = "healthy";
  let note = "Operated by our own team.";
  if (carrier.driver !== "own") {
    if (!driver?.track) [health, note] = ["not_configured", "This driver has no live integration yet."];
    else if (missing.length) [health, note] = ["not_configured", `Missing ${missing.join(", ")}`];
    else if (driver.ping) {
      try {
        await driver.ping(credentialFor(carrier));
        note = "Credentials accepted.";
      } catch (error) {
        [health, note] = ["unhealthy", error instanceof Error ? error.message : "Unknown error"];
      }
    } else [health, note] = ["unknown", "Credentials are present. They are checked on the first tracking sync."];
  }
  await db.update(carriers).set({ health, healthNote: note, healthCheckedAt: new Date() }).where(eq(carriers.id, carrierId));
  await audit(db, actor, "carrier.checked", "carrier", carrierId, `${carrier.name}: ${health}`);
  return { health, note };
}

export async function linkCarrier(shipmentId: string, carrierId: string, trackingNumber: string, actor: Actor) {
  const [carrier] = await db.select().from(carriers).where(eq(carriers.id, carrierId));
  if (!carrier?.enabled) throw new ActionError("Choose an enabled carrier.");
  if (carrier.driver === "own") throw new ActionError("Company-operated shipments do not need a carrier link.");
  await db
    .insert(carrierShipments)
    .values({ shipmentId, carrierId, carrierTrackingNumber: trackingNumber })
    .onConflictDoUpdate({ target: carrierShipments.shipmentId, set: { carrierId, carrierTrackingNumber: trackingNumber, lastError: null, lastSyncedAt: null } });
  await audit(db, actor, "carrier.linked", "shipment", shipmentId, `${carrier.name} ${trackingNumber}`);
}

export async function syncShipment(shipmentId: string, actor: Actor): Promise<number> {
  const [row] = await db
    .select({ link: carrierShipments, carrier: carriers, shipment: shipments })
    .from(carrierShipments)
    .innerJoin(carriers, eq(carriers.id, carrierShipments.carrierId))
    .innerJoin(shipments, eq(shipments.id, carrierShipments.shipmentId))
    .where(eq(carrierShipments.shipmentId, shipmentId));
  if (!row) throw new ActionError("This shipment is not linked to a carrier.");
  const driver = DRIVERS[row.carrier.driver];
  if (!row.carrier.enabled || !driver?.track) throw new ActionError(`${row.carrier.name} does not have a live tracking connection.`);
  const missing = missingCredentials(row.carrier);
  if (missing.length) throw new ActionError(`${row.carrier.name} is not configured. Missing: ${missing.join(", ")}.`);

  let scans: CarrierScan[];
  try {
    scans = await driver.track(row.link.carrierTrackingNumber, credentialFor(row.carrier));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    await db.update(carrierShipments).set({ lastError: message, lastSyncedAt: new Date() }).where(eq(carrierShipments.id, row.link.id));
    await db.update(carriers).set({ health: "unhealthy", healthNote: message, healthCheckedAt: new Date() }).where(eq(carriers.id, row.carrier.id));
    throw new ActionError(`${row.carrier.name} did not respond: ${message}`);
  }

  let added = 0;
  for (const scan of scans.sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())) {
    if (Number.isNaN(scan.occurredAt.getTime())) continue;
    const externalId = sha256(`${row.carrier.driver}|${scan.occurredAt.toISOString()}|${scan.description}`).slice(0, 32);
    const [known] = await db.select({ id: shipmentEvents.id }).from(shipmentEvents).where(and(eq(shipmentEvents.shipmentId, shipmentId), eq(shipmentEvents.externalId, externalId)));
    if (known) continue;
    const [current] = await db.select().from(shipments).where(eq(shipments.id, shipmentId));
    const permitted = scan.status && allowedTransitions(current.status, current.resumeStatus, isInternational(current)).includes(scan.status);
    try {
      if (!permitted) throw new ActionError("informational");
      await changeStatus(
        shipmentId,
        {
          status: scan.status!,
          note: scan.description,
          locationText: scan.location,
          occurredAt: scan.occurredAt,
          source: row.carrier.name,
          externalId,
          proof: scan.status === "delivered" ? { receivedBy: "Confirmed by carrier", relationship: "carrier", location: scan.location } : undefined,
        },
        actor,
      );
    } catch (error) {
      if (!(error instanceof ActionError)) throw error;
      await db
        .insert(shipmentEvents)
        .values({ shipmentId, status: current.status, title: statusLabel(scan.status ?? current.status), description: scan.description, location: scan.location, source: row.carrier.name, externalId, occurredAt: scan.occurredAt })
        .onConflictDoNothing();
    }
    added += 1;
  }
  await db.update(carrierShipments).set({ lastSyncedAt: new Date(), lastError: null }).where(eq(carrierShipments.id, row.link.id));
  await db.update(carriers).set({ health: "healthy", healthNote: "Last sync succeeded.", healthCheckedAt: new Date() }).where(eq(carriers.id, row.carrier.id));
  return added;
}

/** Scheduled fallback used by /api/cron. */
export async function syncDueShipments(limit = 20) {
  const due = await db
    .select({ id: carrierShipments.shipmentId })
    .from(carrierShipments)
    .innerJoin(shipments, eq(shipments.id, carrierShipments.shipmentId))
    .innerJoin(carriers, eq(carriers.id, carrierShipments.carrierId))
    .where(and(eq(carriers.enabled, true), notInArray(shipments.status, ["delivered", "cancelled"]), or(isNull(carrierShipments.lastSyncedAt), lt(carrierShipments.lastSyncedAt, new Date(Date.now() - 30 * 60_000)))))
    .limit(limit);
  const results = await Promise.allSettled(due.map((row) => syncShipment(row.id, SYSTEM)));
  return { attempted: due.length, failed: results.filter((result) => result.status === "rejected").length };
}
