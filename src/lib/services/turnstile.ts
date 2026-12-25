import "server-only";
import { z } from "zod";
import { ActionError } from "@/lib/auth";

const verificationResult = z.object({
  success: z.boolean(),
  action: z.string().optional(),
  "error-codes": z.array(z.string()).optional(),
});

export const turnstileConfigured = () =>
  Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() && process.env.TURNSTILE_SECRET_KEY?.trim());

export async function verifyTurnstile(form: FormData, action: "register" | "login" | "forgot-password" | "reset-password" | "contact") {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!siteKey || !secret) {
    if (process.env.NODE_ENV !== "production") return;
    throw new ActionError("Security verification is not configured. Contact support.");
  }

  const token = form.get("cf-turnstile-response");
  if (typeof token !== "string" || !token || token.length > 2048) {
    throw new ActionError("Complete the security check and try again.");
  }

  let response: Response;
  try {
    response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
  } catch (error) {
    console.error("Turnstile validation request failed", error);
    throw new ActionError("The security check is temporarily unavailable. Please try again.");
  }

  if (!response.ok) {
    console.error("Turnstile validation returned HTTP status", response.status);
    throw new ActionError("The security check is temporarily unavailable. Please try again.");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    console.error("Turnstile returned an invalid response", error);
    throw new ActionError("The security check is temporarily unavailable. Please try again.");
  }

  const result = verificationResult.safeParse(payload);
  if (!result.success) {
    console.error("Turnstile returned an unexpected response shape");
    throw new ActionError("The security check is temporarily unavailable. Please try again.");
  }

  if (!result.data.success || result.data.action !== action) {
    if (result.data["error-codes"]?.length) console.warn("Turnstile rejected a protected form submission", result.data["error-codes"]);
    throw new ActionError("Complete the security check and try again.");
  }
}
