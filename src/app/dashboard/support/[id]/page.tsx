import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { replyToTicket } from "@/app/actions/customer";
import { ActionForm, Input, Submit, Textarea } from "@/components/form";
import { TicketThread } from "@/components/ticket-thread";
import { PageHead, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { supportTickets, ticketMessages } from "@/db/schema";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Ticket" };

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [ticket] = await db.select().from(supportTickets).where(and(eq(supportTickets.id, id), eq(supportTickets.userId, user.id)));
  if (!ticket) notFound();
  const messages = await db.select().from(ticketMessages).where(eq(ticketMessages.ticketId, id)).orderBy(asc(ticketMessages.createdAt));
  return (
    <div className="max-w-3xl">
      <PageHead title={ticket.subject} intro={<span className="flex flex-wrap items-center gap-3">{ticket.reference} <Status value={ticket.status} /> {ticket.shipmentId && <Link className="link" href={`/dashboard/shipments/${ticket.shipmentId}`}>Linked shipment</Link>}</span>} back={{ href: "/dashboard/support", label: "Support tickets" }} />
      <TicketThread messages={messages} customer="You" staffView={false} />
      <Panel title="Reply" className="mt-6">
        <ActionForm action={replyToTicket} reset><input type="hidden" name="ticketId" value={id} /><Textarea label="Message" name="message" /><Input label="Attachment (optional)" name="attachment" type="file" accept=".pdf,.png,.jpg,.jpeg" /><Submit>Send reply</Submit></ActionForm>
      </Panel>
    </div>
  );
}
