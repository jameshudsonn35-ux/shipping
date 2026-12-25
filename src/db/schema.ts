import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  date,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer }>({
  dataType() {
    return "bytea";
  },
});

const id = () => uuid("id").primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").notNull().defaultNow();
/** Monetary column. Always paired with a currency column on the same row. */
const money = (name: string) => numeric(name, { precision: 14, scale: 2 });

/* ───────────── Identity & access ───────────── */

export const roles = pgTable("roles", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  permissions: text("permissions").array().notNull().default(sql`'{}'::text[]`),
  isStaff: boolean("is_staff").notNull().default(false),
});

export const users = pgTable(
  "users",
  {
    id: id(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull().default(""),
    passwordHash: text("password_hash").notNull(),
    countryCode: text("country_code"),
    businessName: text("business_name"),
    role: text("role").notNull().default("customer").references(() => roles.key),
    status: text("status").notNull().default("active"),
    /** prepaid | account (approved third-party / invoiced billing) */
    billingTerms: text("billing_terms").notNull().default("prepaid"),
    emailVerifiedAt: at("email_verified_at"),
    mfaSecret: text("mfa_secret"),
    mfaEnabled: boolean("mfa_enabled").notNull().default(false),
    notifyEmail: boolean("notify_email").notNull().default(true),
    notifySms: boolean("notify_sms").notNull().default(false),
    /** Courier profile */
    courierVehicle: text("courier_vehicle"),
    courierArea: text("courier_area"),
    courierStatus: text("courier_status").notNull().default("available"),
    termsAcceptedAt: at("terms_accepted_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email), index("users_role_idx").on(t.role)],
);

export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    mfaPending: boolean("mfa_pending").notNull().default(false),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    expiresAt: at("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const authTokens = pgTable("auth_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose").notNull(),
  expiresAt: at("expires_at").notNull(),
  usedAt: at("used_at"),
});

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: at("reset_at").notNull(),
});

/* ───────────── Network & configuration ───────────── */

export const countries = pgTable("countries", {
  code: text("code").primaryKey(),
  numericCode: text("numeric_code").notNull(),
  name: text("name").notNull(),
  callingCode: text("calling_code").notNull(),
  currency: text("currency").notNull(),
  zone: text("zone").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  originEnabled: boolean("origin_enabled").notNull().default(false),
  destinationEnabled: boolean("destination_enabled").notNull().default(false),
  postalRequired: boolean("postal_required").notNull().default(true),
  customsNotes: text("customs_notes").notNull().default(""),
});

export const locations = pgTable("locations", {
  id: id(),
  name: text("name").notNull(),
  type: text("type").notNull().default("dropoff"),
  countryCode: text("country_code").notNull().references(() => countries.code),
  city: text("city").notNull(),
  address: text("address").notNull().default(""),
  hours: text("hours").notNull().default(""),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  active: boolean("active").notNull().default(true),
});

export const addresses = pgTable(
  "addresses",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    type: text("type").notNull().default("recipient"),
    fullName: text("full_name").notNull(),
    businessName: text("business_name").notNull().default(""),
    email: text("email").notNull().default(""),
    phone: text("phone").notNull(),
    line1: text("line1").notNull(),
    city: text("city").notNull(),
    region: text("region").notNull().default(""),
    postalCode: text("postal_code").notNull().default(""),
    countryCode: text("country_code").notNull().references(() => countries.code),
    createdAt: createdAt(),
  },
  (t) => [index("addresses_user_idx").on(t.userId)],
);

export const carriers = pgTable("carriers", {
  id: id(),
  name: text("name").notNull(),
  driver: text("driver").notNull(),
  ownership: text("ownership").notNull().default("third_party"),
  /** Prefix of environment variables holding credentials. Secrets are never stored here. */
  credentialsRef: text("credentials_ref").notNull().default(""),
  supportedCountries: text("supported_countries").notNull().default(""),
  enabled: boolean("enabled").notNull().default(false),
  health: text("health").notNull().default("unknown"),
  healthNote: text("health_note").notNull().default(""),
  healthCheckedAt: at("health_checked_at"),
});

export const shippingServices = pgTable("shipping_services", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("package"),
  summary: text("summary").notNull(),
  description: text("description").notNull(),
  method: text("method").notNull(),
  scope: text("scope").notNull().default("international"),
  carrierId: uuid("carrier_id").references(() => carriers.id),
  minDays: integer("min_days"),
  maxDays: integer("max_days"),
  maxWeightKg: numeric("max_weight_kg", { precision: 10, scale: 2 }).notNull(),
  maxLengthCm: integer("max_length_cm").notNull(),
  volumetricDivisor: integer("volumetric_divisor").notNull().default(5000),
  documentsOnly: boolean("documents_only").notNull().default(false),
  quoteOnly: boolean("quote_only").notNull().default(false),
  limitations: text("limitations").notNull().default(""),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const rateRules = pgTable(
  "rate_rules",
  {
    id: id(),
    serviceId: uuid("service_id").notNull().references(() => shippingServices.id, { onDelete: "cascade" }),
    originZone: text("origin_zone").notNull(),
    destinationZone: text("destination_zone").notNull(),
    minWeightKg: numeric("min_weight_kg", { precision: 10, scale: 2 }).notNull().default("0"),
    maxWeightKg: numeric("max_weight_kg", { precision: 10, scale: 2 }).notNull(),
    baseFee: money("base_fee").notNull(),
    perKg: money("per_kg").notNull(),
    currency: text("currency").notNull().default("USD"),
    active: boolean("active").notNull().default(true),
  },
  (t) => [index("rate_rules_lookup_idx").on(t.serviceId, t.originZone, t.destinationZone)],
);

export const surcharges = pgTable("surcharges", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  /** flat | percent_shipping | percent_declared */
  calculation: text("calculation").notNull().default("flat"),
  amount: numeric("amount", { precision: 12, scale: 4 }).notNull(),
  currency: text("currency").notNull().default("USD"),
  scope: text("scope").notNull().default("all"),
  optional: boolean("optional").notNull().default(false),
  active: boolean("active").notNull().default(true),
});

export const taxRules = pgTable("tax_rules", {
  id: id(),
  countryCode: text("country_code").notNull().references(() => countries.code),
  name: text("name").notNull(),
  /** vat | import_duty | customs | local */
  kind: text("kind").notNull(),
  /** shipping = charged at booking on origin-domestic services; import = assessed on declared value */
  appliesTo: text("applies_to").notNull().default("import"),
  percent: numeric("percent", { precision: 7, scale: 4 }).notNull(),
  threshold: money("threshold").notNull().default("0"),
  thresholdCurrency: text("threshold_currency").notNull().default("USD"),
  active: boolean("active").notNull().default(true),
});

export const exchangeRates = pgTable(
  "exchange_rates",
  {
    id: id(),
    currency: text("currency").notNull(),
    /** Units of `currency` per 1 USD */
    perUsd: numeric("per_usd", { precision: 18, scale: 8 }).notNull(),
    source: text("source").notNull().default("manual"),
    effectiveAt: at("effective_at").notNull().defaultNow(),
  },
  (t) => [index("exchange_rates_currency_idx").on(t.currency, t.effectiveAt)],
);

/* ───────────── Shipments ───────────── */

export type Party = {
  fullName: string;
  businessName?: string;
  email: string;
  phone: string;
  line1: string;
  city: string;
  region?: string;
  postalCode?: string;
  countryCode: string;
};

export type PricingSnapshot = {
  serviceName: string;
  billableKg: string;
  actualKg: string;
  volumetricKg: string;
  divisor: number;
  baseCurrency: string;
  exchangeRate: string;
  lines: { code: string; label: string; kind: string; amount: string }[];
  importEstimate: { label: string; amount: string }[];
  quotedAt: string;
};

export const shipments = pgTable(
  "shipments",
  {
    id: id(),
    reference: text("reference").notNull().unique(),
    trackingNumber: text("tracking_number").unique(),
    userId: uuid("user_id").references(() => users.id),
    createdByStaffId: uuid("created_by_staff_id").references(() => users.id),
    serviceId: uuid("service_id").notNull().references(() => shippingServices.id),
    sender: jsonb("sender").$type<Party>().notNull(),
    recipient: jsonb("recipient").$type<Party>().notNull(),
    originCountry: text("origin_country").notNull().references(() => countries.code),
    destinationCountry: text("destination_country").notNull().references(() => countries.code),
    deliveryInstructions: text("delivery_instructions").notNull().default(""),
    shareSenderContact: boolean("share_sender_contact").notNull().default(false),
    status: text("status").notNull().default("shipment_created"),
    /** Status to resume once an exception (e.g. payment_required) is resolved. */
    resumeStatus: text("resume_status"),
    financialStatus: text("financial_status").notNull().default("unpaid"),
    packageCategory: text("package_category").notNull(),
    packagingType: text("packaging_type").notNull(),
    specialHandling: text("special_handling").notNull().default(""),
    declaredValue: money("declared_value").notNull().default("0"),
    currency: text("currency").notNull(),
    shippingTotal: money("shipping_total").notNull(),
    exchangeRate: numeric("exchange_rate", { precision: 18, scale: 8 }).notNull().default("1"),
    pricing: jsonb("pricing").$type<PricingSnapshot>().notNull(),
    actualWeightKg: numeric("actual_weight_kg", { precision: 10, scale: 2 }).notNull(),
    billableWeightKg: numeric("billable_weight_kg", { precision: 10, scale: 2 }).notNull(),
    dutiesPayer: text("duties_payer").notNull().default("recipient"),
    handover: text("handover").notNull().default("pickup"),
    dropoffLocationId: uuid("dropoff_location_id").references(() => locations.id),
    collectionLocationId: uuid("collection_location_id").references(() => locations.id),
    estimatedDelivery: date("estimated_delivery"),
    deliveredAt: at("delivered_at"),
    isDemo: boolean("is_demo").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("shipments_user_idx").on(t.userId, t.createdAt),
    index("shipments_status_idx").on(t.status),
    index("shipments_created_idx").on(t.createdAt),
  ],
);

export const shipmentPackages = pgTable(
  "shipment_packages",
  {
    id: id(),
    shipmentId: uuid("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull().default(1),
    weightKg: numeric("weight_kg", { precision: 10, scale: 2 }).notNull(),
    lengthCm: numeric("length_cm", { precision: 8, scale: 1 }).notNull(),
    widthCm: numeric("width_cm", { precision: 8, scale: 1 }).notNull(),
    heightCm: numeric("height_cm", { precision: 8, scale: 1 }).notNull(),
  },
  (t) => [index("shipment_packages_idx").on(t.shipmentId)],
);

export const shipmentEvents = pgTable(
  "shipment_events",
  {
    id: id(),
    shipmentId: uuid("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    location: text("location").notNull().default(""),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    source: text("source").notNull().default("system"),
    externalId: text("external_id"),
    createdBy: uuid("created_by").references(() => users.id),
    occurredAt: at("occurred_at").notNull().defaultNow(),
  },
  (t) => [
    index("shipment_events_idx").on(t.shipmentId, t.occurredAt),
    uniqueIndex("shipment_events_external_uq").on(t.shipmentId, t.externalId),
  ],
);

export const shipmentAssignments = pgTable(
  "shipment_assignments",
  {
    id: id(),
    shipmentId: uuid("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }),
    courierId: uuid("courier_id").notNull().references(() => users.id),
    type: text("type").notNull(),
    status: text("status").notNull().default("assigned"),
    note: text("note").notNull().default(""),
    createdAt: createdAt(),
    completedAt: at("completed_at"),
  },
  (t) => [index("assignments_courier_idx").on(t.courierId, t.status), index("assignments_shipment_idx").on(t.shipmentId)],
);

export const pickupRequests = pgTable(
  "pickup_requests",
  {
    id: id(),
    shipmentId: uuid("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }).unique(),
    pickupDate: date("pickup_date").notNull(),
    window: text("time_window").notNull(),
    status: text("status").notNull().default("requested"),
    notes: text("notes").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("pickup_date_idx").on(t.pickupDate, t.status)],
);

export const deliveryRequests = pgTable(
  "delivery_requests",
  {
    id: id(),
    shipmentId: uuid("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    requestedDate: date("requested_date"),
    note: text("note").notNull().default(""),
    status: text("status").notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [index("delivery_requests_idx").on(t.shipmentId, t.status)],
);

export const carrierShipments = pgTable("carrier_shipments", {
  id: id(),
  shipmentId: uuid("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }).unique(),
  carrierId: uuid("carrier_id").notNull().references(() => carriers.id),
  carrierTrackingNumber: text("carrier_tracking_number").notNull(),
  lastSyncedAt: at("last_synced_at"),
  lastError: text("last_error"),
});

export const files = pgTable("files", {
  id: id(),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  data: bytea("data").notNull(),
  shipmentId: uuid("shipment_id").references(() => shipments.id, { onDelete: "cascade" }),
  ticketId: uuid("ticket_id"),
  kind: text("kind").notNull().default("document"),
  uploadedBy: uuid("uploaded_by").references(() => users.id),
  createdAt: createdAt(),
});

export const deliveryProofs = pgTable("delivery_proofs", {
  id: id(),
  shipmentId: uuid("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }),
  receivedBy: text("received_by").notNull(),
  relationship: text("relationship").notNull().default("recipient"),
  photoFileId: uuid("photo_file_id").references(() => files.id),
  signature: text("signature"),
  location: text("location").notNull().default(""),
  courierId: uuid("courier_id").references(() => users.id),
  createdAt: createdAt(),
});

/* ───────────── Finance ───────────── */

export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    number: text("number").notNull().unique(),
    publicToken: text("public_token").notNull().unique(),
    shipmentId: uuid("shipment_id").notNull().references(() => shipments.id),
    userId: uuid("user_id").references(() => users.id),
    /** booking | charges */
    kind: text("kind").notNull(),
    reason: text("reason").notNull(),
    billTo: text("bill_to").notNull().default("sender"),
    currency: text("currency").notNull(),
    subtotal: money("subtotal").notNull(),
    taxTotal: money("tax_total").notNull(),
    total: money("total").notNull(),
    amountPaid: money("amount_paid").notNull().default("0"),
    status: text("status").notNull().default("open"),
    blocksDelivery: boolean("blocks_delivery").notNull().default(true),
    dueAt: at("due_at"),
    paidAt: at("paid_at"),
    createdAt: createdAt(),
  },
  (t) => [index("invoices_shipment_idx").on(t.shipmentId), index("invoices_status_idx").on(t.status), index("invoices_user_idx").on(t.userId)],
);

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: id(),
    invoiceId: uuid("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    description: text("description").notNull(),
    amount: money("amount").notNull(),
  },
  (t) => [index("invoice_items_idx").on(t.invoiceId)],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    reference: text("reference").notNull().unique(),
    invoiceId: uuid("invoice_id").notNull().references(() => invoices.id),
    shipmentId: uuid("shipment_id").notNull().references(() => shipments.id),
    userId: uuid("user_id").references(() => users.id),
    method: text("method").notNull(),
    provider: text("provider").notNull(),
    amount: money("amount").notNull(),
    amountReceived: money("amount_received"),
    amountRefunded: money("amount_refunded").notNull().default("0"),
    currency: text("currency").notNull(),
    /** pending | awaiting_verification | processing | paid | partial | failed | expired | refunded */
    status: text("status").notNull().default("pending"),
    gatewayReference: text("gateway_reference"),
    checkoutUrl: text("checkout_url"),
    failureReason: text("failure_reason"),
    payerNote: text("payer_note").notNull().default(""),
    transactionId: text("transaction_id"),
    proofFileId: uuid("proof_file_id").references(() => files.id),
    cryptoName: text("crypto_name"),
    cryptoNetwork: text("crypto_network"),
    cryptoWalletAddress: text("crypto_wallet_address"),
    cryptoQuoteCurrency: text("crypto_quote_currency"),
    cryptoQuoteRate: numeric("crypto_quote_rate", { precision: 36, scale: 18 }),
    cryptoQuoteAmount: numeric("crypto_quote_amount", { precision: 36, scale: 18 }),
    verificationSource: text("verification_source"),
    verificationNote: text("verification_note"),
    verifiedBy: uuid("verified_by").references(() => users.id),
    verifiedAt: at("verified_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("payments_invoice_idx").on(t.invoiceId),
    index("payments_status_idx").on(t.status),
    uniqueIndex("payments_gateway_uq").on(t.provider, t.gatewayReference),
    uniqueIndex("payments_manual_tx_uq").on(t.transactionId).where(sql`${t.transactionId} IS NOT NULL`),
  ],
);

export const refunds = pgTable("refunds", {
  id: id(),
  reference: text("reference").notNull().unique(),
  paymentId: uuid("payment_id").notNull().references(() => payments.id),
  amount: money("amount").notNull(),
  currency: text("currency").notNull(),
  reason: text("reason").notNull(),
  /** requested | completed | rejected | failed */
  status: text("status").notNull().default("requested"),
  externalReference: text("external_reference"),
  requestedBy: uuid("requested_by").references(() => users.id),
  completedBy: uuid("completed_by").references(() => users.id),
  completedAt: at("completed_at"),
  createdAt: createdAt(),
});

export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: id(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    outcome: text("outcome").notNull().default("received"),
    receivedAt: at("received_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("webhook_events_uq").on(t.provider, t.eventId)],
);

/* ───────────── Communication ───────────── */

export const notificationTemplates = pgTable("notification_templates", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  active: boolean("active").notNull().default(true),
});

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    shipmentId: uuid("shipment_id").references(() => shipments.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    address: text("address"),
    title: text("title").notNull(),
    body: text("body").notNull(),
    href: text("href"),
    /** delivered | queued | sent | failed | not_configured */
    status: text("status").notNull(),
    attempts: integer("attempts").notNull().default(0),
    error: text("error"),
    readAt: at("read_at"),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.channel, t.createdAt), index("notifications_queue_idx").on(t.status)],
);

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: id(),
    reference: text("reference").notNull().unique(),
    userId: uuid("user_id").references(() => users.id),
    shipmentId: uuid("shipment_id").references(() => shipments.id),
    source: text("source").notNull().default("dashboard"),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull().default(""),
    category: text("category").notNull(),
    subject: text("subject").notNull(),
    priority: text("priority").notNull().default("normal"),
    status: text("status").notNull().default("open"),
    assignedTo: uuid("assigned_to").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: at("updated_at").notNull().defaultNow(),
  },
  (t) => [index("tickets_user_idx").on(t.userId), index("tickets_status_idx").on(t.status)],
);

export const ticketMessages = pgTable(
  "ticket_messages",
  {
    id: id(),
    ticketId: uuid("ticket_id").notNull().references(() => supportTickets.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id),
    fromStaff: boolean("from_staff").notNull().default(false),
    internal: boolean("internal").notNull().default(false),
    body: text("body").notNull(),
    fileId: uuid("file_id").references(() => files.id),
    createdAt: createdAt(),
  },
  (t) => [index("ticket_messages_idx").on(t.ticketId, t.createdAt)],
);

/* ───────────── Content ───────────── */

export const slides = pgTable("slides", {
  id: id(),
  headline: text("headline").notNull(),
  description: text("description").notNull(),
  image: text("image").notNull(),
  imageAlt: text("image_alt").notNull().default(""),
  primaryLabel: text("primary_label").notNull(),
  primaryHref: text("primary_href").notNull(),
  secondaryLabel: text("secondary_label").notNull(),
  secondaryHref: text("secondary_href").notNull(),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const testimonials = pgTable("testimonials", {
  id: id(),
  quote: text("quote").notNull(),
  author: text("author").notNull(),
  detail: text("detail").notNull().default(""),
  source: text("source").notNull().default(""),
  published: boolean("published").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const faqs = pgTable("faqs", {
  id: id(),
  category: text("category").notNull(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  featured: boolean("featured").notNull().default(false),
  published: boolean("published").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const pages = pgTable("pages", {
  slug: text("slug").primaryKey(),
  title: text("title").notNull(),
  summary: text("summary").notNull().default(""),
  body: text("body").notNull(),
  updatedAt: at("updated_at").notNull().defaultNow(),
});

export const articles = pgTable("articles", {
  id: id(),
  slug: text("slug").notNull().unique(),
  type: text("type").notNull().default("help"),
  category: text("category").notNull(),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  body: text("body").notNull(),
  published: boolean("published").notNull().default(true),
  createdAt: createdAt(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    actorId: uuid("actor_id").references(() => users.id),
    actorLabel: text("actor_label").notNull(),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id").notNull(),
    detail: text("detail").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("audit_created_idx").on(t.createdAt), index("audit_entity_idx").on(t.entity, t.entityId)],
);

export type User = typeof users.$inferSelect;
export type Shipment = typeof shipments.$inferSelect;
export type ShipmentEvent = typeof shipmentEvents.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Country = typeof countries.$inferSelect;
export type Service = typeof shippingServices.$inferSelect;
