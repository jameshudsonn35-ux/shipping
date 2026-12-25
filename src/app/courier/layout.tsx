import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell";
import { can, requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: { default: "My jobs", template: "%s | Portolan courier" }, robots: { index: false } };

export default async function CourierLayout({ children }: { children: ReactNode }) {
  const user = await requireUser("/courier");
  if (!can(user, "courier.work")) notFound();
  return <Shell name={`${user.firstName} ${user.lastName}`} role="Courier" groups={[{ items: [{ href: "/courier", label: "My jobs" }, { href: "/courier/account", label: "My account" }] }]}>{children}</Shell>;
}
