import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { register } from "@/app/actions/auth";
import { ActionForm, Checkbox, Input, Select, Submit, Trap, TurnstileField } from "@/components/form";
import { LocalizedText } from "@/components/localized-text";
import { Notice } from "@/components/ui";
import { getUser } from "@/lib/auth";
import { homeFor } from "@/lib/home";
import { getCountries } from "@/lib/services/platform";
import { turnstileConfigured } from "@/lib/services/turnstile";

export const metadata: Metadata = { title: "Create an account" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [{ next = "" }, user, countries] = await Promise.all([searchParams, getUser(), getCountries()]);
  if (user) redirect(homeFor(user));
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const antiBotReady = turnstileConfigured();
  const registrationAvailable = process.env.NODE_ENV !== "production" || antiBotReady;
  const showTurnstile = antiBotReady && Boolean(turnstileSiteKey);
  return (
    <>
      <h1 className="text-4xl font-bold">Create an account</h1>
      <p className="mt-2 mb-7 text-muted-deep">Already registered? <Link href="/login" className="link">Sign in</Link></p>
      {registrationAvailable ? (
        <ActionForm action={register} className="space-y-5">
          <Trap />
          <input type="hidden" name="next" value={next} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="First name" name="firstName" autoComplete="given-name" />
            <Input label="Last name" name="lastName" autoComplete="family-name" />
            <Input wide label="Business name (optional)" name="businessName" autoComplete="organization" />
            <Input wide label="Email" name="email" type="email" autoComplete="email" />
            <Input label="Phone" name="phone" type="tel" autoComplete="tel" placeholder="+44 …" />
            <Select label="Country" name="countryCode" placeholder="Choose a country" options={countries.map((country) => ({ value: country.code, label: country.name }))} />
            <Input wide label="Password" name="password" type="password" autoComplete="new-password" hint="At least 10 characters, with a letter and a number." />
            <Checkbox name="terms" label={<>I accept the <Link href="/policies/terms" target="_blank" className="link">terms</Link> and the <Link href="/policies/privacy" target="_blank" className="link">privacy policy</Link>.</>} />
          </div>
          {showTurnstile && turnstileSiteKey && <TurnstileField siteKey={turnstileSiteKey} action="register" />}
          <Submit className="btn btn-ink w-full">Create account</Submit>
        </ActionForm>
      ) : (
        <Notice tone="attention">
          <LocalizedText text="Account registration is temporarily unavailable while security verification is being configured." />{" "}
          <Link href="/contact" className="link">Contact support</Link>
        </Notice>
      )}
    </>
  );
}
