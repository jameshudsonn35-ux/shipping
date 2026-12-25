import type { Metadata } from "next";
import Link from "next/link";
import { verifyEmail } from "@/app/actions/auth";
import { ActionForm, Submit } from "@/components/form";

export const metadata: Metadata = { title: "Confirm your email", referrer: "no-referrer" };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  return (
    <>
      <h1 className="text-4xl font-bold">Confirm your email</h1>
      <p className="mt-2 mb-7 text-muted-deep">Press the button to finish. This stops automatic mail scanners from using your link.</p>
      <ActionForm action={verifyEmail}><input type="hidden" name="token" value={token} /><Submit className="btn btn-ink w-full">Confirm email address</Submit></ActionForm>
      <p className="mt-5"><Link href="/dashboard" className="link">Go to your dashboard</Link></p>
    </>
  );
}
