import path from "node:path";
import { and, eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "@/db";
import * as t from "@/db/schema";
import { hashPassword, newReference } from "@/lib/crypto";
import { PERMISSIONS } from "@/lib/auth";
import { assignCourier, changeStatus, createBooking, raiseCharge, type BookingInput } from "@/lib/services/shipments";
import { settlePayment } from "@/lib/services/payments";
import { SYSTEM } from "@/lib/services/platform";
import { toCents } from "@/lib/money";
import { ARTICLES, FAQS, PAGES, SERVICES, SLIDES, TEMPLATES } from "./seed-content";
import { COUNTRY_CATALOG, COUNTRY_CUSTOMS_NOTES } from "./country-data";

const COUNTRY_CATALOG_SEED_KEY = "system.country_catalog_seeded";
const COUNTRY_CATALOG_SEED_VERSION = "2";
const POSTAL_REQUIRED_COUNTRY_CODES = new Set([
  "US", "CA", "MX", "BR", "GB", "IE", "DE", "FR", "NL", "BE", "ES", "IT", "SA", "KE", "ZA", "IN", "SG", "JP", "CN", "AU", "NZ",
]);
const COUNTRIES = COUNTRY_CATALOG.map((country) => ({
  ...country,
  originEnabled: true,
  destinationEnabled: true,
  postalRequired: POSTAL_REQUIRED_COUNTRY_CODES.has(country.code),
  customsNotes: COUNTRY_CUSTOMS_NOTES[country.code] ?? "",
}));

async function seedCountryCatalog() {
  const [seeded] = await db.select({ value: t.settings.value }).from(t.settings).where(eq(t.settings.key, COUNTRY_CATALOG_SEED_KEY));
  if (seeded?.value === COUNTRY_CATALOG_SEED_VERSION) return;

  await db.insert(t.countries).values(COUNTRIES).onConflictDoUpdate({
    target: t.countries.code,
    set: {
      numericCode: sql`excluded.numeric_code`,
      name: sql`excluded.name`,
      callingCode: sql`excluded.calling_code`,
      currency: sql`excluded.currency`,
      zone: sql`excluded.zone`,
      lat: sql`excluded.lat`,
      lng: sql`excluded.lng`,
      originEnabled: sql`excluded.origin_enabled`,
      destinationEnabled: sql`excluded.destination_enabled`,
      postalRequired: sql`excluded.postal_required`,
      customsNotes: sql`CASE WHEN ${t.countries.customsNotes} = '' THEN excluded.customs_notes ELSE ${t.countries.customsNotes} END`,
    },
  });
  await db.insert(t.settings).values({ key: COUNTRY_CATALOG_SEED_KEY, value: COUNTRY_CATALOG_SEED_VERSION }).onConflictDoUpdate({
    target: t.settings.key,
    set: { value: COUNTRY_CATALOG_SEED_VERSION },
  });
}

async function seedNotificationTemplates() {
  await db
    .insert(t.notificationTemplates)
    .values(TEMPLATES.map(([key, name, subject, body]) => ({ key, name, subject, body })))
    .onConflictDoNothing({ target: t.notificationTemplates.key });
}

async function ensureTurnstilePrivacyDisclosure() {
  const [privacy] = await db.select({ body: t.pages.body }).from(t.pages).where(eq(t.pages.slug, "privacy"));
  if (!privacy || privacy.body.includes("Cloudflare Turnstile")) return;
  await db
    .update(t.pages)
    .set({
      body: `${privacy.body.trim()}\n\n## Automated account protection\nWe use Cloudflare Turnstile during account registration to identify automated submissions. Cloudflare processes technical signals, including IP address and browser information, for this purpose. See its privacy policy at https://www.cloudflare.com/privacypolicy/.`,
    })
    .where(eq(t.pages.slug, "privacy"));
}

const LOCATIONS: [string, string, string, string, string, number, number][] = [
  ["London Heathrow Gateway", "facility", "GB", "London", "Shoreham Road, Hounslow", 51.47, -0.45],
  ["London Shoreditch Counter", "dropoff", "GB", "London", "Great Eastern Street", 51.525, -0.081],
  ["Manchester Depot", "facility", "GB", "Manchester", "Trafford Park Road", 53.46, -2.32],
  ["Frankfurt Air Hub", "facility", "DE", "Frankfurt", "Cargo City Süd", 50.03, 8.57],
  ["Berlin Mitte Counter", "dropoff", "DE", "Berlin", "Invalidenstrasse", 52.53, 13.38],
  ["Rotterdam Port Terminal", "facility", "NL", "Rotterdam", "Waalhaven", 51.88, 4.42],
  ["Paris Est Counter", "dropoff", "FR", "Paris", "Rue du Faubourg Saint-Martin", 48.876, 2.36],
  ["New York JFK Gateway", "facility", "US", "New York", "Cargo Area A, Jamaica", 40.65, -73.79],
  ["Brooklyn Counter", "dropoff", "US", "New York", "Atlantic Avenue", 40.688, -73.98],
  ["Toronto Counter", "dropoff", "CA", "Toronto", "Queen Street West", 43.647, -79.4],
  ["Dubai Transit Hub", "facility", "AE", "Dubai", "Dubai Logistics City", 24.89, 55.16],
  ["Dubai Deira Counter", "dropoff", "AE", "Dubai", "Al Maktoum Road", 25.265, 55.32],
  ["Nairobi Delivery Centre", "facility", "KE", "Nairobi", "Mombasa Road", -1.33, 36.88],
  ["Lagos Delivery Centre", "facility", "NG", "Lagos", "Mobolaji Bank Anthony Way, Ikeja", 6.58, 3.35],
  ["Lagos Ikeja Counter", "dropoff", "NG", "Lagos", "Allen Avenue, Ikeja", 6.6, 3.35],
  ["Johannesburg Depot", "facility", "ZA", "Johannesburg", "Kempton Park", -26.13, 28.23],
  ["Singapore Changi Hub", "facility", "SG", "Singapore", "Airline Road", 1.37, 103.99],
  ["Sydney Depot", "facility", "AU", "Sydney", "Mascot", -33.93, 151.19],
];

const ZONES = ["AMERICAS", "EUROPE", "MIDDLE_EAST", "AFRICA", "ASIA_PACIFIC"];
/** Relative distance between zones, used only to generate starter rates an administrator then edits. */
const DISTANCE = [
  [1.0, 1.35, 1.7, 1.9, 1.75],
  [1.35, 0.8, 1.3, 1.5, 1.65],
  [1.7, 1.3, 0.8, 1.3, 1.4],
  [1.9, 1.5, 1.3, 1.1, 1.75],
  [1.75, 1.65, 1.4, 1.75, 1.0],
];

async function seedConfiguration() {
  const all = Object.keys(PERMISSIONS);
  await db.insert(t.roles).values([
    { key: "customer", name: "Customer", description: "Books and manages their own shipments." },
    { key: "admin", name: "Administrator", description: "Full access.", permissions: all.filter((key) => key !== "courier.work"), isStaff: true },
    { key: "operations", name: "Operations", description: "Runs shipments, pickups and support.", permissions: ["shipments.view", "shipments.manage", "customers.view", "support.manage", "charges.manage"], isStaff: true },
    { key: "finance", name: "Finance", description: "Verifies payments and handles refunds.", permissions: ["shipments.view", "customers.view", "payments.view", "payments.verify", "charges.manage", "reports.view", "audit.view"], isStaff: true },
    { key: "courier", name: "Courier", description: "Works on assigned pickups and deliveries.", permissions: ["courier.work"] },
  ]);
  await seedCountryCatalog();
  await db.insert(t.locations).values(LOCATIONS.map(([name, type, countryCode, city, address, lat, lng]) => ({ name, type, countryCode, city, address, lat, lng, hours: type === "dropoff" ? "Mon–Fri 09:00–18:00, Sat 10:00–14:00" : "" })));
  const carriers = await db
    .insert(t.carriers)
    .values([
      { name: "Portolan Network", driver: "own", ownership: "company", enabled: true, health: "healthy", healthNote: "Operated by our own team." },
      { name: "DHL", driver: "dhl", credentialsRef: "DHL", health: "not_configured" },
      { name: "FedEx", driver: "fedex", credentialsRef: "FEDEX", health: "not_configured" },
      { name: "UPS", driver: "ups", credentialsRef: "UPS", health: "not_configured" },
      { name: "Aramex", driver: "aramex", credentialsRef: "ARAMEX", health: "not_configured" },
    ])
    .returning();
  const services = await db.insert(t.shippingServices).values(SERVICES.map((service, index) => ({ ...service, carrierId: carriers[0].id, sortOrder: index }))).returning();

  const serviceId = (slug: string) => services.find((service) => service.slug === slug)!.id;
  const rates: (typeof t.rateRules.$inferInsert)[] = [];
  const plans: [string, [number, number, number, number][]][] = [
    ["international-express", [[0, 5, 38, 9.5], [5, 70, 46, 8.2]]],
    ["international-standard", [[0, 5, 19, 6.2], [5, 70, 25, 5.1]]],
    ["document-delivery", [[0, 2.5, 29, 6]]],
    ["air-freight", [[30, 1000, 95, 4.1]]],
  ];
  ZONES.forEach((originZone, row) =>
    ZONES.forEach((destinationZone, column) => {
      for (const [slug, brackets] of plans) {
        for (const [min, max, base, perKg] of brackets) {
          const factor = DISTANCE[row][column];
          rates.push({ serviceId: serviceId(slug), originZone, destinationZone, minWeightKg: String(min), maxWeightKg: String(max), baseFee: (base * factor).toFixed(2), perKg: (perKg * factor).toFixed(2), currency: "USD" });
        }
      }
    }),
  );
  rates.push(
    { serviceId: serviceId("domestic-courier"), originZone: "DOMESTIC", destinationZone: "DOMESTIC", minWeightKg: "0", maxWeightKg: "5", baseFee: "7.50", perKg: "1.10", currency: "USD" },
    { serviceId: serviceId("domestic-courier"), originZone: "DOMESTIC", destinationZone: "DOMESTIC", minWeightKg: "5", maxWeightKg: "50", baseFee: "9.80", perKg: "0.80", currency: "USD" },
  );
  await db.insert(t.rateRules).values(rates);
  await db.insert(t.surcharges).values([
    { code: "fuel", name: "Fuel surcharge", calculation: "percent_shipping", amount: "12", description: "Follows the fuel index and is reviewed regularly." },
    { code: "cover", name: "Extended cover", calculation: "percent_declared", amount: "1.5", optional: true, description: "Covers loss or damage up to the declared value." },
    { code: "signature", name: "Signature on delivery", calculation: "flat", amount: "4", optional: true, description: "The courier collects a signature at the door." },
  ]);

  const tax = (countryCode: string, name: string, kind: string, percent: number, threshold = 0, thresholdCurrency = "USD", appliesTo = "import") => ({ countryCode, name, kind, percent: String(percent), threshold: String(threshold), thresholdCurrency, appliesTo });
  const europe: [string, number][] = [["DE", 19], ["FR", 20], ["NL", 21], ["BE", 21], ["ES", 21], ["IT", 22], ["IE", 23]];
  await db.insert(t.taxRules).values([
    ...europe.flatMap(([code, vat]) => [tax(code, "Import VAT", "vat", vat), tax(code, "Import duty", "import_duty", 2.5, 150, "EUR"), tax(code, "VAT", "vat", vat, 0, "USD", "shipping")]),
    tax("GB", "Import VAT", "vat", 20), tax("GB", "Import duty", "import_duty", 2.5, 135, "GBP"), tax("GB", "VAT", "vat", 20, 0, "USD", "shipping"),
    tax("AE", "Import VAT", "vat", 5, 300, "AED"), tax("AE", "Import duty", "import_duty", 5, 300, "AED"), tax("AE", "VAT", "vat", 5, 0, "USD", "shipping"),
    tax("SA", "Import VAT", "vat", 15), tax("SA", "Import duty", "import_duty", 5, 1000, "SAR"),
    tax("NG", "Import VAT", "vat", 7.5), tax("NG", "Import duty", "import_duty", 10), tax("NG", "VAT", "vat", 7.5, 0, "USD", "shipping"),
    tax("KE", "Import VAT", "vat", 16), tax("KE", "Import duty", "import_duty", 25), tax("KE", "Import declaration fee", "customs", 2.5), tax("KE", "VAT", "vat", 16, 0, "USD", "shipping"),
    tax("ZA", "Import VAT", "vat", 15), tax("ZA", "VAT", "vat", 15, 0, "USD", "shipping"),
    tax("SG", "GST", "vat", 9, 400, "SGD"), tax("AU", "GST", "vat", 10, 1000, "AUD"), tax("CA", "GST", "vat", 5, 40, "CAD"),
  ]);
  await db.insert(t.exchangeRates).values(
    [["EUR", "0.92"], ["GBP", "0.79"], ["CAD", "1.37"], ["AUD", "1.52"], ["AED", "3.6725"], ["SAR", "3.75"], ["SGD", "1.34"], ["KES", "129"], ["NGN", "1550"], ["ZAR", "18.2"]].map(([currency, perUsd]) => ({ currency, perUsd, source: "starter value" })),
  );
  await db.insert(t.settings).values(
    Object.entries({
      "company.email": "support@portolan.example",
      "company.phone": "+44 20 7946 0100",
      "company.address": "14 Wharf Road, London N1, United Kingdom",
      "company.hours": "Monday to Friday, 08:00–19:00 (London)\nSaturday, 09:00–14:00",
      "company.lat": "51.53",
      "company.lng": "-0.095",
      "bank.name": "Placeholder Bank",
      "bank.account_name": "Replace in Admin → Settings",
      "bank.account_number": "0000 0000 0000",
      "bank.swift": "XXXXXXXX",
      "bank.sandbox": "yes",
    }).map(([key, value]) => ({ key, value })),
  );
  await db.insert(t.slides).values(SLIDES.map((slide, index) => ({ ...slide, sortOrder: index })));
  await db.insert(t.faqs).values(FAQS.map(([category, question, answer, featured], index) => ({ category, question, answer, featured, sortOrder: index })));
  await db.insert(t.pages).values(PAGES);
  await db.insert(t.articles).values(ARTICLES);
  await db.insert(t.notificationTemplates).values(TEMPLATES.map(([key, name, subject, body]) => ({ key, name, subject, body })));
}

/* ── Accounts and demonstration shipments ── */

const DAY = 86_400_000;
const isoDay = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

async function seedAccounts() {
  const accounts = [
    { email: "admin@portolan.example", env: "SEED_ADMIN_PASSWORD", firstName: "Ingrid", lastName: "Solheim", role: "admin" },
    { email: "finance@portolan.example", env: "SEED_FINANCE_PASSWORD", firstName: "Mateus", lastName: "Carvalho", role: "finance" },
    { email: "courier@portolan.example", env: "SEED_COURIER_PASSWORD", firstName: "Wanjiru", lastName: "Kamau", role: "courier", courierVehicle: "Van", courierArea: "London and Nairobi" },
    { email: "customer@portolan.example", env: "SEED_CUSTOMER_PASSWORD", firstName: "Eleanor", lastName: "Whitcombe", role: "customer" },
  ];
  const created: t.User[] = [];
  for (const { env, ...account } of accounts) {
    const password = process.env[env];
    if (!password) continue; // No password configured means no account: never ship a default login.
    const [row] = await db
      .insert(t.users)
      .values({ ...account, phone: "+44 7700 900123", countryCode: "GB", passwordHash: await hashPassword(password), emailVerifiedAt: new Date(), termsAcceptedAt: new Date() })
      .returning();
    created.push(row);
  }
  return created;
}

async function seedDemoShipments(customer: t.User, courier: t.User | undefined) {
  const places = await db.select().from(t.locations);
  const at = (name: string) => places.find((place) => place.name.startsWith(name))?.id;
  const london = { fullName: "Eleanor Whitcombe", businessName: "Whitcombe Ceramics", email: customer.email, phone: "+44 7700 900123", line1: "8 Calvert Avenue", city: "London", region: "", postalCode: "E2 7JP", countryCode: "GB" };

  const base = (recipient: BookingInput["recipient"], serviceSlug: string, extra: Partial<BookingInput> = {}): BookingInput => ({
    sender: london,
    recipient,
    deliveryInstructions: "",
    shareSenderContact: true,
    description: "Stoneware bowls, 6 pieces",
    category: "Homeware",
    packagingType: "Cardboard box",
    specialHandling: ["Fragile"],
    declaredValue: "240",
    packages: [{ quantity: 1, weightKg: 4.2, lengthCm: 40, widthCm: 30, heightCm: 25 }],
    serviceSlug,
    addOns: [],
    currency: "GBP",
    handover: "pickup",
    pickupDate: isoDay(1),
    pickupWindow: "09:00 – 12:00",
    ...extra,
  });

  type Step = [status: string, daysAgo: number, location?: string];
  async function make(trackingNumber: string, input: BookingInput, bookedDaysAgo: number, steps: Step[], receivedBy?: string) {
    const { shipment, invoice } = await createBooking(input, customer, SYSTEM, { demo: true });
    await db.update(t.shipments).set({ trackingNumber, createdAt: new Date(Date.now() - bookedDaysAgo * DAY) }).where(eq(t.shipments.id, shipment.id));
    const [payment] = await db
      .insert(t.payments)
      .values({ reference: newReference("PAY"), invoiceId: invoice.id, shipmentId: shipment.id, userId: customer.id, method: "bank_transfer", provider: "bank", amount: invoice.total, currency: invoice.currency, status: "awaiting_verification", createdAt: new Date(Date.now() - bookedDaysAgo * DAY) })
      .returning();
    await settlePayment(payment.id, { receivedCents: toCents(invoice.total), source: "demonstration", note: "Demonstration record. No money was received." });
    await db.update(t.shipmentEvents).set({ occurredAt: sql`${t.shipmentEvents.occurredAt} - make_interval(days => ${bookedDaysAgo})` }).where(eq(t.shipmentEvents.shipmentId, shipment.id));
    for (const [status, daysAgo, location] of steps) {
      await changeStatus(shipment.id, {
        status,
        locationId: location ? at(location) : undefined,
        occurredAt: new Date(Date.now() - daysAgo * DAY),
        proof: status === "delivered" ? { receivedBy: receivedBy!, relationship: "recipient", location: input.recipient.city } : undefined,
      }, SYSTEM);
    }
    return shipment;
  }

  const nairobi = await make(
    "PTLDEMO000001",
    base({ fullName: "Achieng Odhiambo", businessName: "", email: "achieng@example.com", phone: "+254 700 000 412", line1: "Riverside Drive 22", city: "Nairobi", region: "Nairobi County", postalCode: "00100", countryCode: "KE" }, "international-express", { pickupDate: isoDay(-6), deliveryInstructions: "Call from the gate." }),
    7,
    [["picked_up", 6], ["origin_facility", 5.8, "London Heathrow"], ["export_customs", 5.2, "London Heathrow"], ["departed_origin", 4.9, "London Heathrow"], ["in_transit", 4, "Dubai Transit"], ["arrived_destination", 2.6, "Nairobi"], ["import_customs", 2.2, "Nairobi"]],
  );
  await raiseCharge(nairobi.id, {
    reason: "Import duty and VAT assessed by Kenyan customs",
    items: [{ kind: "duty", description: "Import duty", amount: "60.00" }, { kind: "tax", description: "Import VAT", amount: "62.40" }, { kind: "fee", description: "Customs handling", amount: "9.00" }],
    dueAt: new Date(Date.now() + 5 * DAY),
    blocksDelivery: true,
    billTo: "recipient",
  }, SYSTEM);

  await make(
    "PTLDEMO000002",
    base({ fullName: "Jonas Reiter", businessName: "Reiter Interieur", email: "jonas@example.com", phone: "+1 212 555 0147", line1: "310 Atlantic Avenue", city: "New York", region: "NY", postalCode: "11201", countryCode: "US" }, "international-standard", { pickupDate: isoDay(-4) }),
    5,
    [["picked_up", 4], ["origin_facility", 3.7, "London Heathrow"], ["origin_processing", 3.2, "London Heathrow"], ["departed_origin", 1.5, "London Heathrow"], ["in_transit", 0.8, "Frankfurt"]],
  );
  await make(
    "PTLDEMO000003",
    base({ fullName: "Mei Lin Tan", businessName: "", email: "meilin@example.com", phone: "+65 8000 0199", line1: "71 Duxton Road", city: "Singapore", region: "", postalCode: "089531", countryCode: "SG" }, "international-express", { pickupDate: isoDay(-19) }),
    20,
    [["picked_up", 19], ["origin_facility", 18.8, "London Heathrow"], ["departed_origin", 18, "London Heathrow"], ["in_transit", 17.2, "Dubai Transit"], ["arrived_destination", 16.2, "Singapore"], ["customs_cleared", 15.8, "Singapore"], ["out_for_delivery", 15.2, "Singapore"], ["delivered", 15]],
    "Mei Lin Tan",
  );
  const manchester = { fullName: "Rashid Karim", businessName: "Northern Table", email: "rashid@example.com", phone: "+44 7700 900456", line1: "41 Tib Street", city: "Manchester", region: "", postalCode: "M4 1LX", countryCode: "GB" };
  const local = await make("PTLDEMO000004", base(manchester, "domestic-courier", { pickupDate: isoDay(-1) }), 2, [["picked_up", 1], ["origin_facility", 0.9, "London Heathrow"], ["local_facility", 0.3, "Manchester"]]);
  const waiting = await make("PTLDEMO000005", base({ ...manchester, city: "Leeds", line1: "5 Call Lane", postalCode: "LS1 7BT" }, "domestic-courier"), 0, []);
  if (courier) {
    await assignCourier(local.id, courier.id, "delivery", "", SYSTEM);
    await assignCourier(waiting.id, courier.id, "pickup", "Ring the studio bell.", SYSTEM);
  }
}

/**
 * Applies versioned migrations from /drizzle. A database created with `drizzle-kit push` has
 * tables but no migration history, so it is left alone.
 */
async function prepareSchema() {
  await db.transaction(async (lock) => {
    await lock.execute(sql`select pg_advisory_xact_lock(724118)`);
    const result = await lock.execute<{ tables: string | null; history: string | null }>(
      sql`select to_regclass('public.settings')::text as tables, to_regclass('drizzle.__drizzle_migrations')::text as history`,
    );
    const { tables, history } = result.rows[0];
    if (!tables || history) await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  });
}

async function run() {
  await prepareSchema();
  await db.transaction(async (lock) => {
    await lock.execute(sql`select pg_advisory_xact_lock(724119)`);
    const [seeded] = await db.select().from(t.settings).where(eq(t.settings.key, "system.seeded"));
    if (seeded) {
      await seedCountryCatalog();
      await seedNotificationTemplates();
      await ensureTurnstilePrivacyDisclosure();
      return;
    }
    const [existing] = await db.select({ code: t.countries.code }).from(t.countries).limit(1);
    if (!existing) await seedConfiguration();
    else await seedCountryCatalog();
    const [anyUser] = await db.select({ id: t.users.id }).from(t.users).limit(1);
    const accounts = anyUser ? await db.select().from(t.users) : await seedAccounts();
    const customer = accounts.find((account) => account.role === "customer");
    const [demo] = await db.select({ id: t.shipments.id }).from(t.shipments).where(and(eq(t.shipments.isDemo, true))).limit(1);
    if (customer && !demo && process.env.SEED_DEMO !== "false") await seedDemoShipments(customer, accounts.find((account) => account.role === "courier"));
    await seedNotificationTemplates();
    await ensureTurnstilePrivacyDisclosure();
    await db.insert(t.settings).values({ key: "system.seeded", value: new Date().toISOString() }).onConflictDoNothing();
  });
}

let pending: Promise<void> | null = null;
/** Runs once per process and does nothing when the database is already prepared. */
export function ensureSeeded() {
  pending ??= run().catch((error) => {
    pending = null;
    throw error;
  });
  return pending;
}
