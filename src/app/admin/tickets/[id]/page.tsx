import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { answerTicket } from "@/app/actions/staff";
import { ActionForm, Checkbox, Select, Submit, Textarea } from "@/components/form";
import { TicketThread } from "@/components/ticket-thread";
import { Facts, PageHead, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { supportTickets, ticketMessages } from "@/db/schema";
import { requirePermission } from "@/lib/auth";
import { humanise } from "@/lib/format";

export const metadata: Metadata = { title: "Ticket" };

export default async function AdminTicket({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }] = await Promise.all([params, requirePermission("support.manage")]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, id));
  if (!ticket) notFound();
  const messages = await db.select().from(ticketMessages).where(eq(ticketMessages.ticketId, id)).orderBy(asc(ticketMessages.createdAt));
  const options = (values: string[]) => values.map((value) => ({ value, label: humanise(value) }));
  return (
    <>
      <PageHead title={ticket.subject} intro={<span className="flex items-center gap-3">{ticket.reference}<Status value={ticket.status} /></span>} back={{ href: "/admin/tickets", label: "Support tickets" }} />
      <div className="grid items-start gap-6 lg:grid-cols-[1.7fr_1fr]">
        <div className="space-y-6">
          <TicketThread messages={messages} customer={ticket.name} staffView />
          <Panel title="Answer"><ActionForm key={messages.length} action={answerTicket}><input type="hidden" name="ticketId" value={id} /><Textarea label="Message" name="message" rows={5} /><Checkbox name="internal" label="Internal note, not visible to the customer" /><div className="grid gap-4 sm:grid-cols-2"><Select label="Status after this" name="status" defaultValue={ticket.status === "open" ? "pending" : ticket.status} options={options(["open", "pending", "resolved", "closed"])} /><Select label="Priority" name="priority" defaultValue={ticket.priority} options={options(["low", "normal", "high", "urgent"])} /></div><Submit>Save</Submit></ActionForm></Panel>
        </div>
        <Panel title="Details"><Facts columns={1} items={[["From", ticket.userId ? <Link key="c" className="link" href={`/admin/customers/${ticket.userId}`}>{ticket.name}</Link> : `${ticket.name} (no account)`], ["Email", <a key="e" className="link break-all" href={`mailto:${ticket.email}?subject=${encodeURIComponent(`${ticket.reference}: ${ticket.subject}`)}`}>{ticket.email}</a>], ["Phone", ticket.phone], ["Category", ticket.category], ["Shipment", ticket.shipmentId ? <Link key="s" className="link" href={`/admin/shipments/${ticket.shipmentId}`}>Open shipment</Link> : ""], ["Sent through", ticket.source === "contact_form" ? "Contact form" : "Dashboard"]]} /></Panel>
      </div>
    </>
  );
}
