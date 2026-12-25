import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { login } from "@/app/actions/auth";
import { ActionForm, Input, Submit, Trap, TurnstileField } from "@/components/form";
import { LocalizedText } from "@/components/localized-text";
import { Notice } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { homeFor } from "@/lib/home";
import { turnstileConfigured } from "@/lib/services/turnstile";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string }> }) {
  const [{ next = "", reset }, user] = await Promise.all([searchParams, getUser()]);
  if (user) redirect(homeFor(user));
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const antiBotReady = turnstileConfigured();
  const loginAvailable = process.env.NODE_ENV !== "production" || antiBotReady;
  return (
    <>
      <h1 className="text-4xl font-bold">Sign in</h1>
      <p className="mt-2 mb-7 text-muted-deep">New here? <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="link">Create an account</Link></p>
      {reset && <div className="mb-5"><Notice tone="done">Your password was changed. Sign in with the new one.</Notice></div>}
      {loginAvailable ? (
        <ActionForm action={login}>
          <Trap />
          <input type="hidden" name="next" value={next} />
          <Input label="Email" name="email" type="email" autoComplete="email" />
          <Input label="Password" name="password" type="password" autoComplete="current-password" />
          {antiBotReady && siteKey && <TurnstileField siteKey={siteKey} action="login" />}
          <Submit className="btn btn-ink w-full">Sign in</Submit>
        </ActionForm>
      ) : (
        <Notice tone="attention">
          <LocalizedText text="Sign-in is temporarily unavailable while security verification is being configured." />{" "}
          <Link href="/contact" className="link">Contact support</Link>
        </Notice>
      )}
      <p className="mt-5"><Link href="/forgot-password" className="link">Forgot your password?</Link></p>
    </>
  );
}
