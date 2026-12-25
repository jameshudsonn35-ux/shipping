import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { completeMfa } from "@/app/actions/auth";
import { ActionForm, Input, Submit } from "@/components/form";
import { getMfaPendingUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Two-step sign-in" };

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [{ next = "" }, user] = await Promise.all([searchParams, getMfaPendingUser()]);
  if (!user) redirect("/login");
  return (
    <>
      <h1 className="text-4xl font-bold">Enter your code</h1>
      <p className="mt-2 mb-7 text-muted-deep">Open your authenticator app and type the six-digit code.</p>
      <ActionForm action={completeMfa}>
        <input type="hidden" name="next" value={next} />
        <Input label="Code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus className="font-display text-xl tracking-[0.3em]" />
        <Submit className="btn btn-ink w-full">Continue</Submit>
      </ActionForm>
    </>
  );
}
