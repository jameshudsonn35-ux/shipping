import { unstable_rethrow } from "next/navigation";
import { z, ZodError } from "zod";
import { ActionError } from "./auth";

export type ActionState = {
  ok: boolean;
  message?: string;
  messageTone?: "neutral" | "success" | "error";
  errors?: Record<string, string | undefined>;
  redirect?: string;
  data?: unknown;
} | null;

/** Runs an action body and turns validation and business errors into form feedback. */
export async function handle(body: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await body();
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ZodError) {
      const errors: Record<string, string> = {};
      for (const issue of error.issues) errors[issue.path.join(".")] ??= issue.message;
      return { ok: false, message: "Check the highlighted fields.", errors };
    }
    if (error instanceof ActionError) return { ok: false, message: error.message };
    console.error(error);
    return { ok: false, message: "Something went wrong on our side. Nothing was changed. Try again." };
  }
}

export const formObject = (form: FormData) => Object.fromEntries([...form.entries()].filter(([key]) => !key.startsWith("$")));

/* ── Shared field rules ── */

export const text = (label: string, max = 200) => z.string().trim().min(1, `Enter ${label}.`).max(max, `Keep this under ${max} characters.`);
export const optionalText = (max = 500) => z.string().trim().max(max, `Keep this under ${max} characters.`).default("");
export const email = z.string().trim().toLowerCase().max(200).pipe(z.email("Enter a valid email address."));
export const phone = z.string().trim().regex(/^\+?[0-9][0-9 ()-]{6,19}$/, "Enter a phone number with its country code.");
export const password = z.string().min(10, "Use at least 10 characters.").max(200).regex(/[a-zA-Z]/, "Include a letter.").regex(/[0-9]/, "Include a number.");
export const amount = z.string().trim().regex(/^\d{1,9}(\.\d{1,2})?$/, "Enter an amount such as 120.00.");
export const checkbox = z.preprocess((value) => value === "on" || value === "true" || value === true, z.boolean());
export const id = z.uuid("Choose an option.");
