import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { deleteResource, saveResource } from "@/app/actions/staff";
import { ActionForm, Checkbox, ImageUpload, Input, Select, Submit, Textarea } from "@/components/form";
import { PageHead, Panel } from "@/components/ui";
import { db } from "@/db";
import { carriers, countries, shippingServices } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { humanise } from "@/lib/format";
import { RESOURCES } from "@/lib/resources";

export default async function EditResource({ params, searchParams }: { params: Promise<{ resource: string }>; searchParams: Promise<{ id?: string }> }) {
  const [{ resource: name }, { id = "" }] = await Promise.all([params, searchParams]);
  if (!Object.hasOwn(RESOURCES, name)) notFound();
  const resource = RESOURCES[name];
  await requirePermission(resource.permission);
  if (id && resource.keyField === "id" && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [record] = id ? ((await db.select().from(resource.table).where(eq(resource.key, id))) as Record<string, unknown>[]) : [];
  if ((id && !record) || (!id && resource.canCreate === false)) notFound();
  const needs = (type: string) => resource.fields.some((field) => field.type === type);
  const [countryRows, serviceRows, carrierRows] = await Promise.all([
    needs("country") ? db.select({ value: countries.code, label: countries.name }).from(countries).orderBy(asc(countries.name)) : [],
    needs("service") ? db.select({ value: shippingServices.id, label: shippingServices.name }).from(shippingServices).orderBy(asc(shippingServices.sortOrder)) : [],
    needs("carrier") ? db.select({ value: carriers.id, label: carriers.name }).from(carriers).orderBy(asc(carriers.name)) : [],
  ]);
  return (
    <div className="max-w-3xl">
      <PageHead title={`${record ? "Edit" : "Add"} ${resource.singular}`} back={{ href: `/admin/manage/${name}`, label: resource.title }} />
      <Panel>
        <ActionForm action={saveResource} className="space-y-6">
          <input type="hidden" name="resourceName" value={name} /><input type="hidden" name="recordId" value={id} />
          <div className="grid gap-4 sm:grid-cols-2">
            {resource.fields.map((field) => {
              const value = record?.[field.key];
              const text = value === null || value === undefined ? "" : /^-?\d+\.\d+$/.test(String(value)) ? String(Number(value)) : String(value);
              const common = { name: field.key, label: field.label + (field.required || field.type === "boolean" ? "" : " (optional)"), hint: field.hint };
              if (field.type === "boolean") return <Checkbox key={field.key} name={field.key} label={field.label} defaultChecked={record ? Boolean(value) : ["active", "enabled", "published", "postalRequired"].includes(field.key) && name !== "testimonials"} />;
              if (field.type === "textarea") return <Textarea key={field.key} {...common} defaultValue={text} rows={field.key === "body" ? 18 : 4} />;
              if (field.type === "image") return <ImageUpload key={field.key} name="imageUpload" label={field.label} hint={field.hint} image={text} accept="image/jpeg,image/png" />;
              const options = field.type === "country" ? countryRows : field.type === "service" ? serviceRows : field.type === "carrier" ? carrierRows : field.options?.map((option) => ({ value: option, label: humanise(option.toLowerCase()) }));
              if (options) return <Select key={field.key} {...common} options={options} placeholder="Choose an option" defaultValue={text} />;
              return <Input key={field.key} {...common} defaultValue={text || (record ? "" : field.key.toLowerCase().endsWith("currency") ? "USD" : field.key === "sortOrder" || field.key === "threshold" ? "0" : "")} readOnly={Boolean(record && field.readOnlyOnEdit)} inputMode={field.type === "decimal" || field.type === "number" ? "decimal" : undefined} />;
            })}
          </div>
          <div className="flex gap-3"><Submit>Save {resource.singular}</Submit><Link href={`/admin/manage/${name}`} className="btn btn-line">Cancel</Link></div>
        </ActionForm>
      </Panel>
      {record && resource.canDelete !== false && <ActionForm action={deleteResource} confirm={`Delete this ${resource.singular}? This cannot be undone.`} className="mt-6"><input type="hidden" name="resourceName" value={name} /><input type="hidden" name="recordId" value={id} /><Submit className="btn btn-line">Delete {resource.singular}</Submit></ActionForm>}
    </div>
  );
}
