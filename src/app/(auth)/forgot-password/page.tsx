import type { Metadata } from "next";
import Link from "next/link";
import { forgotPassword } from "@/app/actions/auth";
import { ActionForm, Input, Submit, Trap, TurnstileField } from "@/components/form";
import { LocalizedText } from "@/components/localized-text";
import { Notice } from "@/components/ui";
import { turnstileConfigured } from "@/lib/services/turnstile";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const antiBotReady = turnstileConfigured();
  const resetAvailable = process.env.NODE_ENV !== "production" || antiBotReady;
  return (
    <>
      <h1 className="text-4xl font-bold">Reset your password</h1>
      <p className="mt-2 mb-7 text-muted-deep">
        <LocalizedText text="Enter the email for your account. If it matches an active account, we will send a reset link that works for one hour. If no link arrives, check the address or spam folder, or contact support." />
      </p>
      {resetAvailable ? (
        <ActionForm action={forgotPassword}>
          <Trap />
          <Input label="Email" name="email" type="email" autoComplete="email" />
          {antiBotReady && siteKey && <TurnstileField siteKey={siteKey} action="forgot-password" />}
          <Submit className="btn btn-ink w-full">Send link</Submit>
        </ActionForm>
      ) : (
        <Notice tone="attention">
          <LocalizedText text="Password reset is temporarily unavailable while security verification is being configured." />{" "}
          <Link href="/contact" className="link">Contact support</Link>
        </Notice>
      )}
      <p className="mt-5"><Link href="/login" className="link">Back to sign in</Link></p>
    </>
  );
}
