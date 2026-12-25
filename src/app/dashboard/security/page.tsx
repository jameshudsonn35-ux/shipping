import type { Metadata } from "next";
import { SecurityForms } from "@/components/account-forms";
import { PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Security" };
export default async function SecurityPage() {
  return <><PageHead title="Security" /><SecurityForms user={await requireUser()} /></>;
}
