import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import * as t from "@/db/schema";

/**
 * Declarative definition of everything administrators can configure.
 * One list page, one form and one pair of actions serve every entry below.
 */
export type FieldDef = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "decimal" | "boolean" | "select" | "country" | "service" | "carrier" | "image";
  required?: boolean;
  options?: string[];
  hint?: string;
  readOnlyOnEdit?: boolean;
  min?: number;
};
export type Resource = {
  title: string;
  singular: string;
  intro: string;
  permission: "config.manage" | "content.manage";
  group: "Shipping configuration" | "Website content";
  table: PgTable;
  key: AnyPgColumn;
  keyField: string;
  order: AnyPgColumn;
  columns: string[];
  fields: FieldDef[];
  canCreate?: boolean;
  canDelete?: boolean;
};

const ZONES = ["AMERICAS", "EUROPE", "MIDDLE_EAST", "AFRICA", "ASIA_PACIFIC"];
const RATE_ZONES = [...ZONES, "DOMESTIC"];
const text = (key: string, label: string, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, type: "text", required: true, ...extra });
const flag = (key: string, label: string): FieldDef => ({ key, label, type: "boolean" });
const number = (key: string, label: string, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, type: "number", required: true, ...extra });
const decimal = (key: string, label: string, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, type: "decimal", required: true, min: 0, ...extra });

export const RESOURCES: Record<string, Resource> = {
  countries: {
    title: "Countries", singular: "country", group: "Shipping configuration", permission: "config.manage",
    intro: "Only countries you enable here are offered in the calculator, in booking and on the coverage map.",
    table: t.countries, key: t.countries.code, keyField: "code", order: t.countries.name, columns: ["name", "zone", "currency", "originEnabled", "destinationEnabled"],
    fields: [
      text("code", "ISO code (2 letters)", { readOnlyOnEdit: true }), text("numericCode", "ISO numeric code (3 digits)", { hint: "Used to highlight the country on the map." }), text("name", "Name"), text("callingCode", "Calling code"), text("currency", "Currency code"),
      { key: "zone", label: "Rate zone", type: "select", options: ZONES, required: true }, { key: "lat", label: "Latitude", type: "decimal", required: true }, { key: "lng", label: "Longitude", type: "decimal", required: true },
      flag("originEnabled", "We collect in this country"), flag("destinationEnabled", "We deliver to this country"), flag("postalRequired", "Postal code required"),
      { key: "customsNotes", label: "Customs notes shown to customers", type: "textarea" },
    ],
  },
  services: {
    title: "Shipping services", singular: "service", group: "Shipping configuration", permission: "config.manage",
    intro: "Active services appear on the website. Prices come from the pricing rules.",
    table: t.shippingServices, key: t.shippingServices.id, keyField: "id", order: t.shippingServices.sortOrder, columns: ["name", "scope", "method", "minDays", "maxDays", "active"],
    fields: [
      text("name", "Name"), text("slug", "Web address name", { hint: "Lowercase letters, numbers and hyphens." }), { key: "icon", label: "Icon", type: "select", options: ["plane", "globe", "file", "truck", "boxes", "ship", "package", "briefcase", "cart"], required: true },
      text("summary", "Short description"), { key: "description", label: "Full description", type: "textarea", required: true }, text("method", "Transport method"),
      { key: "scope", label: "Scope", type: "select", options: ["international", "domestic", "business", "addon"], required: true, hint: "Only international and domestic services are priced automatically." },
      { key: "carrierId", label: "Carrier", type: "carrier" }, number("minDays", "Fastest delivery (business days)", { required: false }), number("maxDays", "Slowest delivery (business days)", { required: false }),
      decimal("maxWeightKg", "Maximum weight (kg)"), number("maxLengthCm", "Longest side (cm)"), number("volumetricDivisor", "Volumetric divisor", { min: 1, hint: "L × W × H in cm divided by this gives kg." }),
      { key: "limitations", label: "Package limitations", type: "textarea" }, flag("documentsOnly", "Documents only"), flag("quoteOnly", "Quote required (no automatic price)"), flag("active", "Active"), number("sortOrder", "Order"),
    ],
  },
  rates: {
    title: "Pricing rules", singular: "pricing rule", group: "Shipping configuration", permission: "config.manage",
    intro: "A route is available when a rule covers its zones and weight. Price = base fee + billable kg × price per kg.",
    table: t.rateRules, key: t.rateRules.id, keyField: "id", order: t.rateRules.originZone, columns: ["serviceId", "originZone", "destinationZone", "minWeightKg", "maxWeightKg", "baseFee", "perKg", "currency", "active"],
    fields: [
      { key: "serviceId", label: "Service", type: "service", required: true }, { key: "originZone", label: "From zone", type: "select", options: RATE_ZONES, required: true }, { key: "destinationZone", label: "To zone", type: "select", options: RATE_ZONES, required: true },
      decimal("minWeightKg", "Above (kg)"), decimal("maxWeightKg", "Up to and including (kg)"), decimal("baseFee", "Base fee"), decimal("perKg", "Price per kg"), text("currency", "Currency code"), flag("active", "Active"),
    ],
  },
  surcharges: {
    title: "Surcharges and options", singular: "surcharge", group: "Shipping configuration", permission: "config.manage",
    intro: "Mandatory surcharges are added to every price. Optional ones can be chosen while booking.",
    table: t.surcharges, key: t.surcharges.id, keyField: "id", order: t.surcharges.name, columns: ["name", "calculation", "amount", "scope", "optional", "active"],
    fields: [
      text("code", "Internal code"), text("name", "Name"), { key: "description", label: "Description", type: "textarea" }, { key: "calculation", label: "Calculation", type: "select", options: ["flat", "percent_shipping", "percent_declared"], required: true },
      decimal("amount", "Amount or percentage"), text("currency", "Currency (flat amounts)"), { key: "scope", label: "Applies to", type: "select", options: ["all", "international", "domestic"], required: true }, flag("optional", "Optional for the customer"), flag("active", "Active"),
    ],
  },
  taxes: {
    title: "Taxes and duties", singular: "tax rule", group: "Shipping configuration", permission: "config.manage",
    intro: "Rules per country. Import rules feed the duty estimate; shipping rules are charged on domestic bookings. Have a customs adviser confirm these values.",
    table: t.taxRules, key: t.taxRules.id, keyField: "id", order: t.taxRules.countryCode, columns: ["countryCode", "name", "kind", "appliesTo", "percent", "threshold", "active"],
    fields: [
      { key: "countryCode", label: "Country", type: "country", required: true }, text("name", "Name on the invoice"), { key: "kind", label: "Kind", type: "select", options: ["vat", "import_duty", "customs", "local"], required: true },
      { key: "appliesTo", label: "Applies to", type: "select", options: ["import", "shipping"], required: true }, decimal("percent", "Percentage"), decimal("threshold", "Applies above declared value"), text("thresholdCurrency", "Threshold currency"), flag("active", "Active"),
    ],
  },
  exchange: {
    title: "Exchange rates", singular: "exchange rate", group: "Shipping configuration", permission: "config.manage",
    intro: "Add a new row to change a rate. Earlier rows stay as history, and past invoices keep the rate they were priced with.",
    table: t.exchangeRates, key: t.exchangeRates.id, keyField: "id", order: t.exchangeRates.currency, columns: ["currency", "perUsd", "source", "effectiveAt"], canDelete: false,
    fields: [text("currency", "Currency code", { readOnlyOnEdit: true }), decimal("perUsd", "Units per 1 USD"), text("source", "Source")],
  },
  locations: {
    title: "Locations", singular: "location", group: "Shipping configuration", permission: "config.manage",
    intro: "Facilities used for scans, drop-off counters and collection points.",
    table: t.locations, key: t.locations.id, keyField: "id", order: t.locations.name, columns: ["name", "type", "city", "countryCode", "active"],
    fields: [text("name", "Name"), { key: "type", label: "Type", type: "select", options: ["facility", "dropoff", "collection"], required: true }, { key: "countryCode", label: "Country", type: "country", required: true }, text("city", "City"), text("address", "Address"), text("hours", "Opening hours", { required: false }), { key: "lat", label: "Latitude", type: "decimal", required: true }, { key: "lng", label: "Longitude", type: "decimal", required: true }, flag("active", "Active")],
  },
  carriers: {
    title: "Carrier providers", singular: "carrier", group: "Shipping configuration", permission: "config.manage",
    intro: "Credentials live in environment variables, never in the database. Disable a carrier at any time without affecting the others.",
    table: t.carriers, key: t.carriers.id, keyField: "id", order: t.carriers.name, columns: ["name", "driver", "ownership", "enabled", "health"], canDelete: false,
    fields: [text("name", "Name"), { key: "driver", label: "Driver", type: "select", options: ["own", "dhl", "fedex", "ups", "aramex"], required: true }, { key: "ownership", label: "Operated by", type: "select", options: ["company", "third_party"], required: true }, text("credentialsRef", "Credentials reference", { required: false, hint: "Prefix of the environment variables, for example DHL for DHL_API_KEY." }), text("supportedCountries", "Supported countries", { required: false, hint: "Internal note, for example GB, DE, FR." }), flag("enabled", "Enabled")],
  },
  slides: {
    title: "Homepage slides", singular: "slide", group: "Website content", permission: "content.manage", intro: "Shown in the homepage hero, in order.",
    table: t.slides, key: t.slides.id, keyField: "id", order: t.slides.sortOrder, columns: ["headline", "active", "sortOrder"],
    fields: [text("headline", "Headline"), { key: "description", label: "Description", type: "textarea", required: true }, { key: "image", label: "Slide image", type: "image", required: true, hint: "Upload a JPG or PNG image up to 5 MB." }, text("imageAlt", "Image description"), text("primaryLabel", "Main button text"), text("primaryHref", "Main button link"), text("secondaryLabel", "Second button text"), text("secondaryHref", "Second button link"), flag("active", "Active"), number("sortOrder", "Order")],
  },
  testimonials: {
    title: "Testimonials", singular: "testimonial", group: "Website content", permission: "content.manage", intro: "Publish only genuine customer reviews. The homepage section stays hidden until one is published.",
    table: t.testimonials, key: t.testimonials.id, keyField: "id", order: t.testimonials.sortOrder, columns: ["author", "detail", "source", "published"],
    fields: [{ key: "quote", label: "Review", type: "textarea", required: true }, text("author", "Customer name"), text("detail", "Role or city", { required: false }), text("source", "Where the review came from", { hint: "For your records, for example an email or a review site." }), flag("published", "Published"), number("sortOrder", "Order")],
  },
  faqs: {
    title: "FAQs", singular: "question", group: "Website content", permission: "content.manage", intro: "Featured questions also appear on the homepage.",
    table: t.faqs, key: t.faqs.id, keyField: "id", order: t.faqs.sortOrder, columns: ["question", "category", "featured", "published"],
    fields: [text("question", "Question"), { key: "answer", label: "Answer", type: "textarea", required: true }, text("category", "Category"), flag("featured", "Show on homepage"), flag("published", "Published"), number("sortOrder", "Order")],
  },
  pages: {
    title: "Policies", singular: "policy", group: "Website content", permission: "content.manage", intro: "Legal and policy pages. Start a heading with ## and a list item with a hyphen.",
    table: t.pages, key: t.pages.slug, keyField: "slug", order: t.pages.title, columns: ["title", "slug", "updatedAt"], canCreate: false, canDelete: false,
    fields: [text("slug", "Web address name", { readOnlyOnEdit: true }), text("title", "Title"), text("summary", "Summary"), { key: "body", label: "Content", type: "textarea", required: true }],
  },
  articles: {
    title: "Help and journal articles", singular: "article", group: "Website content", permission: "content.manage", intro: "Help articles appear in the Help Center. Journal articles appear in the journal.",
    table: t.articles, key: t.articles.id, keyField: "id", order: t.articles.title, columns: ["title", "type", "category", "published"],
    fields: [text("title", "Title"), text("slug", "Web address name"), { key: "type", label: "Type", type: "select", options: ["help", "journal"], required: true }, text("category", "Category"), text("summary", "Summary"), { key: "body", label: "Content", type: "textarea", required: true }, flag("published", "Published")],
  },
  templates: {
    title: "Email and message templates", singular: "template", group: "Website content", permission: "content.manage", intro: "Edit the subject and plain-text message. Action buttons and branded HTML are added automatically. Available placeholders: {{name}}, {{email}}, {{ip}}, {{tracking}}, {{reference}}, {{sender}}, {{recipient}}, {{destination}}, {{status}}, {{note}}, {{amount}}, {{reason}}, {{payment}}.",
    table: t.notificationTemplates, key: t.notificationTemplates.key, keyField: "key", order: t.notificationTemplates.name, columns: ["name", "subject", "active"], canCreate: false, canDelete: false,
    fields: [text("key", "Key", { readOnlyOnEdit: true }), text("name", "Name"), text("subject", "Subject"), { key: "body", label: "Message", type: "textarea", required: true }, flag("active", "Send this message")],
  },
};
