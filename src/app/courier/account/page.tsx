import type { Metadata } from "next";
import { ProfileForms, SecurityForms } from "@/components/account-forms";
import { LocalizedContent } from "@/components/localized-text";
import { PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "My account" };
export default async function AccountPage() {
  const user = await requireUser("/courier/account");
  return <LocalizedContent><><PageHead title="My account" /><div className="space-y-6"><ProfileForms user={user} /><SecurityForms user={user} /></div></></LocalizedContent>;
}
