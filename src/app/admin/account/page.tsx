import type { Metadata } from "next";
import { ProfileForms, SecurityForms } from "@/components/account-forms";
import { PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "My account" };
export default async function AccountPage() {
  const user = await requireUser("/admin/account");
  return <><PageHead title="My account" /><div className="space-y-6"><ProfileForms user={user} /><SecurityForms user={user} /></div></>;
}
