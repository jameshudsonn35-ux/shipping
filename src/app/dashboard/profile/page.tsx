import type { Metadata } from "next";
import { ProfileForms } from "@/components/account-forms";
import { PageHead } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Profile" };
export default async function ProfilePage() {
  return <><PageHead title="Profile" /><ProfileForms user={await requireUser()} /></>;
}
