import type { Metadata } from "next";
import Link from "next/link";
import { asc, desc, eq, sql } from "drizzle-orm";
import { Empty, PageHead, Pagination, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { supportTickets } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatDateTime, humanise } from "@/lib/format";

export const metadata: Metadata = { title: "Support tickets" };
const SIZE = 20;

export default async function AdminTickets({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  await requirePermission("support.manage");
  const query = await searchParams;
  const status = ["open", "pending", "resolved", "closed"].includes(query.status ?? "") ? query.status! : "";
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const where = status ? eq(supportTickets.status, status) : undefined;
  const [rows, total] = await Promise.all([
    db.select().from(supportTickets).where(where).orderBy(asc(sql`array_position(array['urgent','high','normal','low'], ${supportTickets.priority})`), desc(supportTickets.updatedAt)).limit(SIZE).offset((page - 1) * SIZE),
    db.$count(supportTickets, where),
  ]);
  return (
    <>
      <PageHead title="Support tickets" intro="Includes messages from the contact form." />
      <Panel flush>
        <ul className="flex flex-wrap gap-1.5 border-b border-sand p-5">{["", "open", "pending", "resolved", "closed"].map((key) => <li key={key}><Link href={`/admin/tickets${key ? `?status=${key}` : ""}`} aria-current={status === key ? "true" : undefined} className={`inline-flex min-h-9 items-center rounded-control px-3 text-sm font-medium ${status === key ? "bg-ink text-cream" : "bg-cream hover:bg-sand"}`}>{key ? humanise(key) : "All"}</Link></li>)}</ul>
        {rows.length ? <table className="rtable"><thead><tr><th>Subject</th><th>From</th><th>Category</th><th>Priority</th><th>Updated</th><th>Status</th></tr></thead><tbody>{rows.map((ticket) => <tr key={ticket.id}><td data-label="Subject"><span><Link className="link" href={`/admin/tickets/${ticket.id}`}>{ticket.subject}</Link><span className="block text-sm text-muted">{ticket.reference}</span></span></td><td data-label="From">{ticket.name}{!ticket.userId && " (guest)"}</td><td data-label="Category">{ticket.category}</td><td data-label="Priority">{humanise(ticket.priority)}</td><td data-label="Updated">{formatDateTime(ticket.updatedAt)}</td><td data-label="Status"><Status value={ticket.status} /></td></tr>)}</tbody></table> : <Empty title="No tickets here" />}
        <Pagination page={page} pages={Math.ceil(total / SIZE)} params={{ status }} path="/admin/tickets" />
      </Panel>
    </>
  );
}
