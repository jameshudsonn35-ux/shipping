import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { markAllRead } from "@/app/actions/customer";
import { ActionForm, Submit } from "@/components/form";
import { Empty, PageHead, Panel } from "@/components/ui";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const rows = await db.select().from(notifications).where(and(eq(notifications.userId, user.id), eq(notifications.channel, "in_app"))).orderBy(desc(notifications.createdAt)).limit(60);
  return (
    <>
      <PageHead title="Notifications" intro={<>Choose how you hear from us in your <Link href="/dashboard/profile" className="link">profile</Link>.</>}>{rows.some((row) => !row.readAt) && <ActionForm action={markAllRead} quiet className=""><Submit className="btn btn-line">Mark all as read</Submit></ActionForm>}</PageHead>
      <Panel flush>
        {rows.length ? <ul>{rows.map((row) => <li key={row.id} className={`border-b border-l-4 border-b-sand p-5 last:border-b-0 ${row.readAt ? "border-l-transparent" : "border-l-burnt"}`}><div className="flex flex-wrap justify-between gap-x-6"><p className={row.readAt ? "font-medium" : "font-bold"}>{row.href ? <Link href={row.href} className="hover:underline">{row.title}</Link> : row.title}{!row.readAt && <span className="sr-only"> (new)</span>}</p><time className="text-sm text-muted">{formatDateTime(row.createdAt)}</time></div><p className="mt-1 text-muted-deep">{row.body}</p></li>)}</ul> : <Empty title="Nothing new">Shipment and payment updates will appear here.</Empty>}
      </Panel>
    </>
  );
}
