import type { Metadata } from "next";
import Link from "next/link";
import { resetPassword } from "@/app/actions/auth";
import { ActionForm, Input, Submit, Trap, TurnstileField } from "@/components/form";
import { LocalizedText } from "@/components/localized-text";
import { Notice } from "@/components/ui";
import { turnstileConfigured } from "@/lib/services/turnstile";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const antiBotReady = turnstileConfigured();
  const resetAvailable = process.env.NODE_ENV !== "production" || antiBotReady;
  return (
    <>
      <h1 className="mb-7 text-4xl font-bold">Choose a new password</h1>
      {resetAvailable ? (
        <ActionForm action={resetPassword}>
          <Trap />
          <input type="hidden" name="token" value={token} />
          <Input label="New password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters, with a letter and a number." />
          {antiBotReady && siteKey && <TurnstileField siteKey={siteKey} action="reset-password" />}
          <Submit className="btn btn-ink w-full">Save password</Submit>
        </ActionForm>
      ) : (
        <Notice tone="attention">
          <LocalizedText text="Password reset is temporarily unavailable while security verification is being configured." />{" "}
          <Link href="/contact" className="link">Contact support</Link>
        </Notice>
      )}
    </>
  );
}
