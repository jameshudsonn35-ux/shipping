import type { Metadata } from "next";
import Link from "next/link";
import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { Empty, PageHead, Pagination, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { shipments, users } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Customers" };
const SIZE = 20;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requirePermission("customers.view");
  const query = await searchParams;
  const q = query.q?.trim().slice(0, 80) ?? "";
  const page = Math.max(1, Math.floor(Number(query.page)) || 1);
  const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const where = and(eq(users.role, "customer"), q ? or(ilike(users.email, pattern), ilike(users.firstName, pattern), ilike(users.lastName, pattern), ilike(users.businessName, pattern)) : undefined);
  const [rows, total] = await Promise.all([
    db.select({ user: users, shipments: count(shipments.id) }).from(users).leftJoin(shipments, eq(shipments.userId, users.id)).where(where).groupBy(users.id).orderBy(desc(users.createdAt)).limit(SIZE).offset((page - 1) * SIZE),
    db.$count(users, where),
  ]);
  return (
    <>
      <PageHead title="Customers" />
      <Panel flush>
        <form className="flex gap-3 border-b border-sand p-5"><label className="sr-only" htmlFor="customer-search">Search customers</label><input id="customer-search" name="q" type="search" defaultValue={q} placeholder="Name, business or email" className="control" /><button className="btn btn-ink">Search</button></form>
        {rows.length ? <table className="rtable"><thead><tr><th>Customer</th><th>Email</th><th>Shipments</th><th>Billing</th><th>Joined</th><th>Status</th></tr></thead><tbody>{rows.map(({ user, shipments: total }) => <tr key={user.id}><td data-label="Customer"><span><Link className="link" href={`/admin/customers/${user.id}`}>{user.firstName} {user.lastName}</Link>{user.businessName && <span className="block text-sm text-muted">{user.businessName}</span>}</span></td><td data-label="Email" className="break-all">{user.email}</td><td data-label="Shipments">{total}</td><td data-label="Billing">{user.billingTerms === "account" ? "Invoiced" : "Prepaid"}</td><td data-label="Joined">{formatDate(user.createdAt)}</td><td data-label="Status"><Status value={user.status} /></td></tr>)}</tbody></table> : <Empty title="No customers found" />}
        <Pagination page={page} pages={Math.ceil(total / SIZE)} params={{ q }} path="/admin/customers" />
      </Panel>
    </>
  );
}
