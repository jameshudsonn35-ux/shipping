import { cache } from "react";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, countries, exchangeRates, files, settings, shippingServices } from "@/db/schema";
import { ActionError } from "@/lib/auth";
import sharp from "sharp";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Executor = Tx | typeof db;
export type Actor = { id: string | null; label: string };
export const SYSTEM: Actor = { id: null, label: "System" };
export const actorOf = (user: { id: string; firstName: string; lastName: string; email: string }): Actor => ({
  id: user.id,
  label: `${user.firstName} ${user.lastName} (${user.email})`,
});

/** Settings editable from Admin → Settings. */
export const SETTING_FIELDS = [
  { key: "company.name", label: "Company name", group: "Company", fallback: "Portolan" },
  { key: "company.intro", label: "Footer introduction", group: "Company", fallback: "International courier and freight, with every charge itemised and every scan on the record." },
  { key: "company.email", label: "Support email", group: "Company", fallback: "" },
  { key: "company.phone", label: "Support phone", group: "Company", fallback: "" },
  { key: "company.address", label: "Office address", group: "Company", fallback: "" },
  { key: "company.hours", label: "Business hours", group: "Company", fallback: "" },
  { key: "company.lat", label: "Office latitude", group: "Company", fallback: "" },
  { key: "company.lng", label: "Office longitude", group: "Company", fallback: "" },
  { key: "social.instagram", label: "Instagram URL", group: "Social links", fallback: "" },
  { key: "social.linkedin", label: "LinkedIn URL", group: "Social links", fallback: "" },
  { key: "social.x", label: "X URL", group: "Social links", fallback: "" },
  { key: "bank.name", label: "Bank name", group: "Bank transfer", fallback: "" },
  { key: "bank.account_name", label: "Account name", group: "Bank transfer", fallback: "" },
  { key: "bank.account_number", label: "Account number or IBAN", group: "Bank transfer", fallback: "" },
  { key: "bank.swift", label: "SWIFT / BIC", group: "Bank transfer", fallback: "" },
  { key: "bank.sandbox", label: "Placeholder account (yes or no). While yes, checkout warns payers not to send money", group: "Bank transfer", fallback: "no" },
  { key: "invoice.due_days", label: "Days to pay for account customers", group: "Invoicing", fallback: "30" },
  { key: "footer.link_1_label", label: "Extra footer link 1: label", group: "Footer", fallback: "" },
  { key: "footer.link_1_url", label: "Extra footer link 1: address", group: "Footer", fallback: "" },
  { key: "footer.link_2_label", label: "Extra footer link 2: label", group: "Footer", fallback: "" },
  { key: "footer.link_2_url", label: "Extra footer link 2: address", group: "Footer", fallback: "" },
] as const;

export type SettingKey = (typeof SETTING_FIELDS)[number]["key"];

export const getSettings = cache(async (): Promise<Record<SettingKey, string>> => {
  const rows = await db.select().from(settings);
  const stored = new Map(rows.map((row) => [row.key, row.value]));
  return Object.fromEntries(SETTING_FIELDS.map((field) => [field.key, stored.get(field.key) ?? field.fallback])) as Record<SettingKey, string>;
});

export const getCountries = cache(() => db.select().from(countries).orderBy(asc(countries.name)));
export const getServices = cache(() =>
  db.select().from(shippingServices).where(eq(shippingServices.active, true)).orderBy(asc(shippingServices.sortOrder)),
);

export async function countryName(code: string) {
  return (await getCountries()).find((country) => country.code === code)?.name ?? code;
}

/** Latest rate per currency, expressed as units per 1 USD. */
export const getRates = cache(async (): Promise<Map<string, string>> => {
  const rows = await db.select().from(exchangeRates).orderBy(desc(exchangeRates.effectiveAt));
  const latest = new Map<string, string>([["USD", "1"]]);
  for (const row of rows) if (!latest.has(row.currency)) latest.set(row.currency, row.perUsd);
  return latest;
});

export async function audit(executor: Executor, actor: Actor, action: string, entity: string, entityId: string, detail = "") {
  await executor.insert(auditLogs).values({ actorId: actor.id, actorLabel: actor.label, action, entity, entityId, detail: detail.slice(0, 1000) });
}

/* ── File storage with content sniffing ── */

const SIGNATURES: [string, number[]][] = [
  ["application/pdf", [0x25, 0x50, 0x44, 0x46]],
  ["image/png", [0x89, 0x50, 0x4e, 0x47]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
];
export const MAX_UPLOAD = 5 * 1024 * 1024;

export async function storeFile(
  value: FormDataEntryValue | null,
  options: { kind: string; shipmentId?: string; ticketId?: string; uploadedBy?: string | null; imagesOnly?: boolean },
  executor: Executor = db,
): Promise<string | null> {
  if (!value || typeof value === "string" || value.size === 0) return null;
  if (value.size > MAX_UPLOAD) throw new ActionError("The file is larger than 5 MB. Choose a smaller one.");
  let data = Buffer.from(await value.arrayBuffer());
  const mime = SIGNATURES.find(([, bytes]) => bytes.every((byte, index) => data[index] === byte))?.[0];
  if (!mime || (options.imagesOnly && !mime.startsWith("image/"))) {
    throw new ActionError(options.imagesOnly ? "Upload a JPG or PNG image." : "Upload a PDF, JPG or PNG file.");
  }
  if (mime.startsWith("image/")) {
    try {
      const image = sharp(data, { limitInputPixels: 20_000_000, failOn: "error" }).rotate();
      data = mime === "image/png"
        ? await image.png({ compressionLevel: 9 }).toBuffer()
        : await image.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    } catch (error) {
      console.warn("Rejected an image that could not be safely decoded", error);
      throw new ActionError("This image could not be verified. Upload a valid JPG or PNG file.");
    }
    if (data.byteLength > MAX_UPLOAD) throw new ActionError("The processed image is larger than 5 MB. Choose a smaller image.");
  }
  const extension = mime === "application/pdf" ? ".pdf" : mime === "image/png" ? ".png" : ".jpg";
  const baseName = value.name.replace(/[^\w.\- ]/g, "_").replace(/\.[^.]*$/, "").slice(0, 100) || "attachment";
  const [row] = await executor
    .insert(files)
    .values({
      name: `${baseName}${extension}`,
      mime,
      size: data.byteLength,
      data,
      kind: options.kind,
      shipmentId: options.shipmentId,
      ticketId: options.ticketId,
      uploadedBy: options.uploadedBy,
    })
    .returning({ id: files.id });
  return row.id;
}
