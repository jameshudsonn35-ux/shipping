import type { Metadata } from "next";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { and, count, eq, inArray, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { invoices, notifications } from "@/db/schema";
import { Shell } from "@/components/shell";
import { LocalizedContent } from "@/components/localized-text";
import { requireUser } from "@/lib/auth";
import { homeFor } from "@/lib/home";

export const metadata: Metadata = { title: { default: "Dashboard", template: "%s | Portolan" }, robots: { index: false } };

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  if (user.role !== "customer") redirect(homeFor(user));
  const [[due], [unread]] = await Promise.all([
    db.select({ total: count() }).from(invoices).where(and(eq(invoices.userId, user.id), inArray(invoices.status, ["open", "partially_paid"]), ne(invoices.status, "void"))),
    db.select({ total: count() }).from(notifications).where(and(eq(notifications.userId, user.id), eq(notifications.channel, "in_app"), isNull(notifications.readAt))),
  ]);
  return (
    <Shell
      name={`${user.firstName} ${user.lastName}`}
      role={user.businessName ?? "Customer"}
      groups={[
        { items: [{ href: "/dashboard", label: "Overview" }, { href: "/dashboard/book", label: "Book a shipment" }, { href: "/track", label: "Track a shipment" }] },
        { title: "Shipping", items: [{ href: "/dashboard/shipments", label: "My shipments" }, { href: "/dashboard/history", label: "Shipping history" }, { href: "/dashboard/addresses", label: "Saved addresses" }] },
        { title: "Account", items: [{ href: "/dashboard/payments", label: "Payments and invoices", badge: due.total }, { href: "/dashboard/notifications", label: "Notifications", badge: unread.total }, { href: "/dashboard/support", label: "Support tickets" }, { href: "/dashboard/profile", label: "Profile" }, { href: "/dashboard/security", label: "Security" }] },
      ]}
    >
      <LocalizedContent>{children}</LocalizedContent>
    </Shell>
  );
}
