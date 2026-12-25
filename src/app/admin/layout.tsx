import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { payments, supportTickets } from "@/db/schema";
import { Shell, type NavGroup } from "@/components/shell";
import { can, requireUser } from "@/lib/auth";
import { humanise } from "@/lib/format";
import { RESOURCES } from "@/lib/resources";

export const metadata: Metadata = { title: { default: "Admin", template: "%s | Portolan admin" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireUser("/admin");
  if (!user.isStaff) notFound();
  const [toVerify, openTickets] = await Promise.all([db.$count(payments, eq(payments.status, "awaiting_verification")), db.$count(supportTickets, eq(supportTickets.status, "open"))]);
  const item = (permission: string, href: string, label: string, badge?: number) => (can(user, permission) ? [{ href, label, badge }] : []);
  const manage = (group: string) => Object.entries(RESOURCES).filter(([, resource]) => resource.group === group && can(user, resource.permission)).map(([key, resource]) => ({ href: `/admin/manage/${key}`, label: resource.title }));
  const groups: NavGroup[] = [
    { items: [{ href: "/admin", label: "Overview" }, ...item("shipments.view", "/admin/shipments", "Shipments"), ...item("shipments.manage", "/admin/pickups", "Pickups and requests"), ...item("customers.view", "/admin/customers", "Customers"), ...item("support.manage", "/admin/tickets", "Support tickets", openTickets)] },
    { title: "Finance", items: [...item("payments.view", "/admin/payments", "Payments and refunds", toVerify), ...item("reports.view", "/admin/reports", "Reports")] },
    { title: "Shipping configuration", items: manage("Shipping configuration") },
    { title: "Website content", items: manage("Website content") },
    { title: "Organisation", items: [...item("staff.manage", "/admin/staff", "Staff and roles"), ...item("config.manage", "/admin/settings", "Settings"), ...item("config.manage", "/admin/system", "Integrations"), ...item("audit.view", "/admin/audit", "Audit log"), { href: "/admin/account", label: "My account" }] },
  ].filter((group) => group.items.length);
  return <Shell groups={groups} name={`${user.firstName} ${user.lastName}`} role={humanise(user.role)}>{children}</Shell>;
}
