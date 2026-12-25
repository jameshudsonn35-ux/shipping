import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { openTicket } from "@/app/actions/customer";
import { ActionForm, Input, Select, Submit, Textarea } from "@/components/form";
import { LocalizedText } from "@/components/localized-text";
import { Empty, PageHead, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { shipments, supportTickets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { TICKET_CATEGORIES } from "@/lib/status";

export const metadata: Metadata = { title: "Support tickets" };

export default async function SupportTicketsPage({ searchParams }: { searchParams: Promise<{ shipment?: string }> }) {
  const [{ shipment }, user] = await Promise.all([searchParams, requireUser()]);
  const [tickets, mine] = await Promise.all([
    db.select().from(supportTickets).where(eq(supportTickets.userId, user.id)).orderBy(desc(supportTickets.updatedAt)),
    db.select().from(shipments).where(eq(shipments.userId, user.id)).orderBy(desc(shipments.createdAt)).limit(50),
  ]);
  return (
    <>
      <PageHead title="Support tickets" intro={<>Many answers are in the <Link href="/support" className="link">Help Center</Link>.</>} />
      <div className="grid items-start gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Panel title="Your tickets" flush>
          {tickets.length ? <ul>{tickets.map((ticket) => <li key={ticket.id} className="border-b border-sand last:border-0"><Link href={`/dashboard/support/${ticket.id}`} className="flex items-start justify-between gap-4 p-5 hover:bg-[#fbf7f0]"><span><span className="block font-semibold">{ticket.subject}</span><span className="text-sm text-muted">{ticket.reference}, {ticket.category}. <LocalizedText text="Updated {{date}}" values={{ date: formatDateTime(ticket.updatedAt) }} /></span></span><Status value={ticket.status} /></Link></li>)}</ul> : <Empty title="No tickets" />}
        </Panel>
        <Panel title="Open a ticket">
          <ActionForm action={openTicket}>
            <Select label="Shipment (optional)" name="shipmentId" placeholder="Not about a specific shipment" defaultValue={shipment ?? ""} options={mine.map((row) => ({ value: row.id, label: `${row.trackingNumber ?? row.reference} to ${row.recipient.city}` }))} />
            <div className="grid gap-4 sm:grid-cols-2"><Select label="Category" name="category" placeholder="Choose a category" options={TICKET_CATEGORIES} defaultValue={shipment ? "Tracking" : ""} /><Select label="Priority" name="priority" options={[{ value: "normal", label: "Normal" }, { value: "low", label: "Low" }, { value: "high", label: "High" }]} /></div>
            <Input label="Subject" name="subject" />
            <Textarea label="Message" name="message" rows={5} />
            <Input label="Attachment (optional)" name="attachment" type="file" accept=".pdf,.png,.jpg,.jpeg" hint="PDF, JPG or PNG, up to 5 MB." />
            <Submit>Open ticket</Submit>
          </ActionForm>
        </Panel>
      </div>
    </>
  );
}
