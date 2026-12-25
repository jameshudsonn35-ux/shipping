import type { Metadata } from "next";
import { desc, ilike, or } from "drizzle-orm";
import { Empty, PageHead, Pagination, Panel } from "@/components/ui";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatDateTime, humanise } from "@/lib/format";

export const metadata: Metadata = { title: "Audit log" };
const SIZE = 40;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requirePermission("audit.view");
  const query = await searchParams;
  const q = query.q?.trim().slice(0, 80) ?? "";
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const where = q ? or(ilike(auditLogs.actorLabel, pattern), ilike(auditLogs.action, pattern), ilike(auditLogs.detail, pattern)) : undefined;
  const [rows, total] = await Promise.all([db.select().from(auditLogs).where(where).orderBy(desc(auditLogs.createdAt)).limit(SIZE).offset((page - 1) * SIZE), db.$count(auditLogs, where)]);
  return (
    <>
      <PageHead title="Audit log" intro="Important changes to shipments, money, accounts and configuration." />
      <Panel flush>
        <form className="flex gap-3 border-b border-sand p-5"><label className="sr-only" htmlFor="audit-search">Search the log</label><input id="audit-search" name="q" type="search" defaultValue={q} placeholder="Person, action or reference" className="control" /><button className="btn btn-ink">Search</button></form>
        {rows.length ? <table className="rtable"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td data-label="When" className="whitespace-nowrap">{formatDateTime(row.createdAt)}</td><td data-label="Who">{row.actorLabel}</td><td data-label="Action">{humanise(row.action.replace(".", " "))}</td><td data-label="Detail" className="max-w-md break-words"><span className="line-clamp-3">{row.detail}</span></td></tr>)}</tbody></table> : <Empty title="Nothing found" />}
        <Pagination page={page} pages={Math.ceil(total / SIZE)} params={{ q }} path="/admin/audit" />
      </Panel>
    </>
  );
}
