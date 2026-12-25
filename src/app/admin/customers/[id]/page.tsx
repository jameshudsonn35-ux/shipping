import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { updateCustomer } from "@/app/actions/staff";
import { ActionForm, Checkbox, Select, Submit } from "@/components/form";
import { ShipmentCard } from "@/components/shipment-card";
import { Empty, Facts, PageHead, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { payments, supportTickets, users } from "@/db/schema";
import { can, requirePermission } from "@/lib/auth";
import { formatDate, METHOD_LABELS } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { countryName } from "@/lib/services/platform";
import { searchShipments } from "@/lib/shipment-query";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, staff] = await Promise.all([params, requirePermission("customers.view")]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [customer] = await db.select().from(users).where(and(eq(users.id, id), eq(users.role, "customer")));
  if (!customer) notFound();
  const [result, paid, tickets] = await Promise.all([
    searchShipments({ userId: id }),
    can(staff, "payments.view") ? db.select().from(payments).where(eq(payments.userId, id)).orderBy(desc(payments.createdAt)).limit(10) : Promise.resolve([]),
    db.select().from(supportTickets).where(eq(supportTickets.userId, id)).orderBy(desc(supportTickets.updatedAt)).limit(10),
  ]);
  return (
    <>
      <PageHead title={`${customer.firstName} ${customer.lastName}`} intro={customer.businessName} back={{ href: "/admin/customers", label: "Customers" }}><Status value={customer.status} /></PageHead>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.7fr]">
        <div className="space-y-6">
          <Panel title="Contact"><Facts columns={1} items={[["Email", `${customer.email}${customer.emailVerifiedAt ? "" : " (not confirmed)"}`], ["Phone", customer.phone], ["Country", customer.countryCode ? await countryName(customer.countryCode) : ""], ["Joined", formatDate(customer.createdAt)], ["Two-step sign-in", customer.mfaEnabled ? "On" : "Off"]]} /></Panel>
          {can(staff, "customers.manage") && <Panel title="Account"><ActionForm action={updateCustomer}><input type="hidden" name="userId" value={id} /><Select label="Status" name="status" defaultValue={customer.status} options={[{ value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }]} hint="Suspending signs the customer out everywhere." /><Select label="Billing" name="billingTerms" defaultValue={customer.billingTerms} options={[{ value: "prepaid", label: "Pay before shipping" }, { value: "account", label: "Approved for invoiced billing" }]} /><Checkbox name="verified" defaultChecked={Boolean(customer.emailVerifiedAt)} label="Email address confirmed" />{customer.mfaEnabled && <Checkbox name="resetMfa" label="Reset two-step sign-in (check their identity first)" />}<Submit>Save</Submit></ActionForm></Panel>}
          <Panel title="Tickets">{tickets.length ? <ul className="space-y-2">{tickets.map((ticket) => <li key={ticket.id} className="flex justify-between gap-3">{can(staff, "support.manage") ? <Link className="link" href={`/admin/tickets/${ticket.id}`}>{ticket.subject}</Link> : ticket.subject}<Status value={ticket.status} /></li>)}</ul> : <p className="text-muted-deep">No tickets.</p>}</Panel>
        </div>
        <div className="space-y-6">
          <Panel title={`Shipments (${result.total})`} flush>{result.rows.length ? result.rows.map(({ shipment, service }) => <ShipmentCard key={shipment.id} shipment={shipment} service={service} href={`/admin/shipments/${shipment.id}`} />) : <Empty title="No shipments yet" />}</Panel>
          {can(staff, "payments.view") && <Panel title="Latest payments" flush>{paid.length ? <table className="rtable"><thead><tr><th>Reference</th><th>Date</th><th>Method</th><th>Amount</th><th>Status</th></tr></thead><tbody>{paid.map((payment) => <tr key={payment.id}><td data-label="Reference" className="code">{payment.reference}</td><td data-label="Date">{formatDate(payment.createdAt)}</td><td data-label="Method">{METHOD_LABELS[payment.method]}</td><td data-label="Amount">{formatMoney(payment.amount, payment.currency)}</td><td data-label="Status"><Status value={payment.status} /></td></tr>)}</tbody></table> : <Empty title="No payments yet" />}</Panel>}
        </div>
      </div>
    </>
  );
}
