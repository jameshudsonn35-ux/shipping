import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, count, sql } from "drizzle-orm";
import { testCarrier } from "@/app/actions/staff";
import { ActionForm, Submit } from "@/components/form";
import { Empty, PageHead, Pagination, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { shippingServices } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatDateTime, humanise } from "@/lib/format";
import { RESOURCES } from "@/lib/resources";

const SIZE = 25;

export default async function ManagePage({ params, searchParams }: { params: Promise<{ resource: string }>; searchParams: Promise<{ q?: string; page?: string }> }) {
  const [{ resource: name }, query] = await Promise.all([params, searchParams]);
  if (!Object.hasOwn(RESOURCES, name)) notFound();
  const resource = RESOURCES[name];
  await requirePermission(resource.permission);
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const q = query.q?.trim().slice(0, 60) ?? "";
  const services = name === "rates" ? await db.select({ id: shippingServices.id, name: shippingServices.name }).from(shippingServices) : [];
  const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const matched = services.filter((service) => q && service.name.toLowerCase().includes(q.toLowerCase())).map((service) => service.id);
  const where = q ? sql`(${resource.table}::text ilike ${pattern}${matched.length ? sql` or ${sql.join(matched.map((id) => sql`${resource.table}::text ilike ${`%${id}%`}`), sql` or `)}` : sql``})` : undefined;
  const [rows, [{ total }]] = await Promise.all([
    db.select().from(resource.table).where(where).orderBy(asc(resource.order), asc(resource.key)).limit(SIZE).offset((page - 1) * SIZE) as Promise<Record<string, unknown>[]>,
    db.select({ total: count() }).from(resource.table).where(where),
  ]);
  const label = (key: string) => resource.fields.find((field) => field.key === key)?.label ?? humanise(key.replace(/([A-Z])/g, " $1").toLowerCase());
  const show = (key: string, value: unknown) => {
    if (value === null || value === undefined || value === "") return "Not set";
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (value instanceof Date) return formatDateTime(value);
    if (key === "serviceId") return services.find((service) => service.id === value)?.name ?? "Unknown";
    if (key === "health") return <Status value={String(value)} />;
    if (/^-?\d+\.\d+$/.test(String(value))) return String(Number(value));
    return /^[a-z_]+$/.test(String(value)) || /^[A-Z]+(_[A-Z]+)+$/.test(String(value)) ? humanise(String(value).toLowerCase()) : String(value);
  };
  return (
    <>
      <PageHead title={resource.title} intro={resource.intro}>{resource.canCreate !== false && <Link href={`/admin/manage/${name}/edit`} className="btn btn-accent">Add {resource.singular}</Link>}</PageHead>
      <Panel flush>
        <form className="flex gap-3 border-b border-sand p-5"><label className="sr-only" htmlFor="resource-search">Search</label><input id="resource-search" type="search" name="q" defaultValue={q} placeholder={`Search ${resource.title.toLowerCase()}`} className="control" /><button className="btn btn-ink">Search</button></form>
        {rows.length ? (
          <div className="overflow-x-auto"><table className="rtable"><thead><tr>{resource.columns.map((key) => <th key={key}>{label(key)}</th>)}<th></th></tr></thead><tbody>{rows.map((row) => { const id = String(row[resource.keyField]); return (
            <tr key={id}>{resource.columns.map((key, index) => <td key={key} data-label={label(key)} className={index === 0 ? "font-medium" : ""}><span className="line-clamp-2">{show(key, row[key])}</span></td>)}<td data-label=""><span className="flex items-center gap-4"><Link className="link" href={`/admin/manage/${name}/edit?id=${encodeURIComponent(id)}`}>Edit</Link>{name === "carriers" && <ActionForm action={testCarrier} className="flex flex-wrap items-center gap-2"><input type="hidden" name="carrierId" value={id} /><Submit className="btn btn-line btn-sm">Check</Submit></ActionForm>}</span></td></tr>
          ); })}</tbody></table></div>
        ) : <Empty title={q ? "Nothing matches that search" : `No ${resource.title.toLowerCase()} yet`} />}
        <Pagination page={page} pages={Math.ceil(total / SIZE)} params={{ q }} path={`/admin/manage/${name}`} />
      </Panel>
    </>
  );
}
