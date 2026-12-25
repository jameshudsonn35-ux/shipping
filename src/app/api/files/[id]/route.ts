import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { files, invoices, payments, shipmentAssignments, shipments, slides, supportTickets, ticketMessages } from "@/db/schema";
import { viewerFor } from "@/lib/access";
import { can, getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
const missing = () => Response.json({ error: "Not found" }, { status: 404 });

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return missing();
  const [file] = await db.select().from(files).where(eq(files.id, id));
  if (!file) return missing();
  const user = await getUser();
  let allowed = false;
  if (file.shipmentId) {
    const [shipment] = await db.select().from(shipments).where(eq(shipments.id, file.shipmentId));
    allowed = Boolean(shipment) && (await viewerFor(shipment, user)) !== "public";
    if (!allowed && user && can(user, "courier.work")) {
      const jobs = await db.select({ courierId: shipmentAssignments.courierId }).from(shipmentAssignments).where(eq(shipmentAssignments.shipmentId, file.shipmentId));
      allowed = jobs.some((job) => job.courierId === user.id);
    }
  } else if (file.ticketId && user) {
    const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, file.ticketId));
    const [message] = await db.select().from(ticketMessages).where(eq(ticketMessages.fileId, file.id));
    allowed = can(user, "support.manage") || (ticket?.userId === user.id && !message?.internal);
  } else if (file.kind === "slide") {
    const [slide] = await db
      .select({ active: slides.active })
      .from(slides)
      .where(and(eq(slides.image, `/api/files/${file.id}`), eq(slides.active, true)));
    allowed = Boolean(slide) || can(user, "content.manage");
  } else if (file.kind === "payment_proof") {
    const [row] = await db
      .select({ payment: payments, invoice: invoices })
      .from(payments)
      .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
      .where(eq(payments.proofFileId, file.id));
    const token = new URL(request.url).searchParams.get("token");
    allowed = Boolean(row && (
      (user && can(user, "payments.verify")) ||
      (user && row.payment.userId === user.id) ||
      (token && row.invoice.publicToken === token)
    ));
  }
  if (!allowed) return missing();
  const disposition = file.mime.startsWith("image/") ? "inline" : "attachment";
  return new Response(new Uint8Array(file.data), {
    headers: { "Content-Type": file.mime, "Content-Length": String(file.size), "Content-Disposition": `${disposition}; filename="${file.name}"`, "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'; sandbox", "X-Content-Type-Options": "nosniff" },
  });
}
