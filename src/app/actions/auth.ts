"use server";

import { and, eq, gt, isNull, ne } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { authTokens, countries, sessions, users } from "@/db/schema";
import { checkbox, email, formObject, handle, optionalText, password, phone, text, type ActionState } from "@/lib/action";
import { ActionError, allowRequest, clientIp, createSession, currentSessionHash, destroySession, getMfaPendingUser, getUser, requireUser, siteUrl } from "@/lib/auth";
import { decrypt, encrypt, hashPassword, newTotpSecret, randomToken, sha256, verifyPassword, verifyTotp } from "@/lib/crypto";
import { homeFor } from "@/lib/home";
import { actorOf, audit } from "@/lib/services/platform";
import { emailConfigured, sendTemplateEmail } from "@/lib/services/notify";
import { verifyTurnstile } from "@/lib/services/turnstile";

const safeNext = (value: unknown) => (typeof value === "string" && /^\/(?![/\\])/.test(value) ? value : null);

async function issueToken(userId: string, purpose: "verify" | "reset", hours: number) {
  const token = randomToken();
  await db.insert(authTokens).values({ tokenHash: sha256(token), userId, purpose, expiresAt: new Date(Date.now() + hours * 3_600_000) });
  return token;
}

async function sendVerification(user: { id: string; email: string; firstName: string; lastName: string }) {
  if (!emailConfigured()) return false;
  const token = await issueToken(user.id, "verify", 48);
  try {
    await sendTemplateEmail(
      user.email,
      "email_verification",
      { name: `${user.firstName} ${user.lastName}`, email: user.email },
      `${await siteUrl()}/verify-email?token=${token}`,
      "Confirm email",
    );
    return true;
  } catch (error) {
    console.error("verification email failed", error);
    return false;
  }
}

async function sendLoginAlert(user: { email: string; firstName: string; lastName: string }) {
  if (!emailConfigured()) return;
  await sendTemplateEmail(
    user.email,
    "login_alert",
    { name: `${user.firstName} ${user.lastName}`, email: user.email, ip: await clientIp() },
    `${await siteUrl()}/forgot-password`,
    "Reset password",
  ).catch((error) => console.error("login alert email failed", error));
}

export async function register(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const input = z
      .object({
        firstName: text("your first name", 80),
        lastName: text("your last name", 80),
        businessName: optionalText(120),
        email,
        phone,
        password,
        countryCode: text("your country", 2),
        terms: checkbox.refine(Boolean, "Accept the terms to create an account."),
        next: z.string().optional(),
      })
      .parse({ terms: false, ...formObject(form) });
    if (form.get("website")) throw new ActionError("Registration could not be completed.");
    const ip = await clientIp();
    const [ipAllowed, emailAllowed] = await Promise.all([
      process.env.NODE_ENV === "production" ? allowRequest(`register:${ip}`, 20, 3600) : Promise.resolve(true),
      allowRequest(`register-email:${sha256(input.email)}`, 3, 3600),
    ]);
    if (!ipAllowed || !emailAllowed) throw new ActionError("Too many account creation attempts. Try again in an hour.");
    await verifyTurnstile(form, "register");
    const [country] = await db.select().from(countries).where(eq(countries.code, input.countryCode));
    if (!country) return { ok: false, errors: { countryCode: "Choose a country." }, message: "Check the highlighted fields." };
    const [user] = await db
      .insert(users)
      .values({
        firstName: input.firstName,
        lastName: input.lastName,
        businessName: input.businessName || null,
        email: input.email,
        phone: input.phone,
        countryCode: input.countryCode,
        passwordHash: await hashPassword(input.password),
        termsAcceptedAt: new Date(),
      })
      .onConflictDoNothing()
      .returning();
    if (!user) return { ok: false, errors: { email: "This email already has an account. Sign in instead." }, message: "Check the highlighted fields." };
    await sendVerification(user);
    await createSession(user.id, false);
    return { ok: true, redirect: safeNext(input.next) ?? "/dashboard" };
  });
}

export async function login(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const input = z.object({ email, password: z.string().min(1, "Enter your password."), next: z.string().optional() }).parse(formObject(form));
    if (form.get("website")) throw new ActionError("Sign-in could not be completed.");
    const allowed = (await allowRequest(`login:${await clientIp()}`, 30, 900)) && (await allowRequest(`login:${input.email}`, 8, 900));
    if (!allowed) throw new ActionError("Too many sign-in attempts. Wait 15 minutes and try again.");
    await verifyTurnstile(form, "login");
    const [user] = await db.select().from(users).where(eq(users.email, input.email));
    // Hash even when the account is unknown so response time gives nothing away.
    const valid = user ? await verifyPassword(input.password, user.passwordHash) : (await hashPassword(input.password), false);
    if (!user || !valid) throw new ActionError("That email and password do not match.");
    if (user.status !== "active") throw new ActionError("This account is suspended. Contact support for help.");
    const loginSession = await createSession(user.id, user.mfaEnabled);
    const next = safeNext(input.next);
    if (user.mfaEnabled) return { ok: true, redirect: `/login/mfa${next ? `?next=${encodeURIComponent(next)}` : ""}` };
    if (!loginSession.knownDevice) await sendLoginAlert(user);
    const home = homeFor(user);
    return { ok: true, redirect: next && (user.role === "customer" || !next.startsWith("/dashboard")) ? next : home };
  });
}

export async function completeMfa(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await getMfaPendingUser();
    if (!user?.mfaSecret) return { ok: false, redirect: "/login" };
    if (!(await allowRequest(`mfa:${user.id}`, 6, 600))) throw new ActionError("Too many codes tried. Wait 10 minutes and try again.");
    if (!verifyTotp(decrypt(user.mfaSecret), String(form.get("code") ?? ""))) return { ok: false, errors: { code: "That code is not right. Check the newest code in your app." } };
    await destroySession();
    const loginSession = await createSession(user.id, false);
    if (!loginSession.knownDevice) await sendLoginAlert(user);
    return { ok: true, redirect: safeNext(form.get("next")) ?? homeFor(user) };
  });
}

export async function logout() {
  await destroySession();
  redirect("/");
}

export async function forgotPassword(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const input = z.object({ email }).parse(formObject(form));
    if (form.get("website")) throw new ActionError("Password reset request could not be completed.");
    const ip = await clientIp();
    const [ipAllowed, emailAllowed] = await Promise.all([
      process.env.NODE_ENV === "production" ? allowRequest(`forgot:${ip}`, 20, 3600) : Promise.resolve(true),
      allowRequest(`forgot-email:${sha256(input.email)}`, 3, 3600),
    ]);
    if (!ipAllowed || !emailAllowed) throw new ActionError("Too many password reset requests. Try again in an hour.");
    await verifyTurnstile(form, "forgot-password");
    if (!emailConfigured()) throw new ActionError("Password reset emails are not available yet. Contact support and we will help you back in.");
    const [user] = await db.select().from(users).where(and(eq(users.email, input.email), eq(users.status, "active")));
    if (user) {
      const token = await issueToken(user.id, "reset", 1);
      await sendTemplateEmail(
        user.email,
        "password_reset",
        { name: `${user.firstName} ${user.lastName}`, email: user.email },
        `${await siteUrl()}/reset-password?token=${token}`,
        "Reset password",
      ).catch((error) => console.error("reset email failed", error));
    }
    return {
      ok: true,
      messageTone: "neutral",
      message: "If an active account matches this address, a reset link will be sent. Check your inbox and spam folder; if no link arrives, verify the address or contact support.",
    };
  });
}

export async function resetPassword(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const input = z.object({ token: z.string().min(20, "This link is not valid."), password }).parse(formObject(form));
    if (form.get("website")) throw new ActionError("Password reset could not be completed.");
    if (!(await allowRequest(`reset-password:${await clientIp()}`, 12, 900))) {
      throw new ActionError("Too many password reset attempts. Wait 15 minutes and try again.");
    }
    await verifyTurnstile(form, "reset-password");
    const tokenHash = sha256(input.token);
    const [validToken] = await db
      .select({ tokenHash: authTokens.tokenHash })
      .from(authTokens)
      .where(and(eq(authTokens.tokenHash, tokenHash), eq(authTokens.purpose, "reset"), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())))
      .limit(1);
    if (!validToken) throw new ActionError("This link has expired or was already used. Ask for a new one.");
    const newHash = await hashPassword(input.password);
    const done = await db.transaction(async (tx) => {
      const [token] = await tx
        .update(authTokens)
        .set({ usedAt: new Date() })
        .where(and(eq(authTokens.tokenHash, tokenHash), eq(authTokens.purpose, "reset"), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())))
        .returning();
      if (!token) return false;
      await tx.update(users).set({ passwordHash: newHash }).where(eq(users.id, token.userId));
      await tx.delete(sessions).where(eq(sessions.userId, token.userId));
      return true;
    });
    if (!done) throw new ActionError("This link has expired or was already used. Ask for a new one.");
    return { ok: true, redirect: "/login?reset=1" };
  });
}

export async function verifyEmail(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const [token] = await db
      .update(authTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(authTokens.tokenHash, sha256(String(form.get("token") ?? ""))), eq(authTokens.purpose, "verify"), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date())))
      .returning();
    if (!token) throw new ActionError("This link has expired or was already used. Ask for a new one from your profile.");
    const [user] = await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(and(eq(users.id, token.userId), isNull(users.emailVerifiedAt)))
      .returning();
    if (user && emailConfigured()) {
      await sendTemplateEmail(
        user.email,
        "welcome",
        { name: `${user.firstName} ${user.lastName}`, email: user.email },
        `${await siteUrl()}/login`,
        "Sign in",
      ).catch((error) => console.error("welcome email failed", error));
    }
    return { ok: true, message: user ? "Your email address is confirmed." : "Your email is already confirmed." };
  });
}

export async function resendVerification(): Promise<ActionState> {
  return handle(async () => {
    const user = await requireUser();
    if (user.emailVerifiedAt) return { ok: true, message: "Your email is already confirmed." };
    if (!(await allowRequest(`verify:${user.id}`, 3, 3600))) throw new ActionError("We already sent a few links. Check your inbox or try again in an hour.");
    if (!(await sendVerification(user))) throw new ActionError("Email sending is not set up on this site yet, so no link was sent.");
    return { ok: true, message: `We sent a new link to ${user.email}.` };
  });
}

async function signedIn() {
  const user = await getUser();
  if (!user) throw new ActionError("Your session has ended. Sign in again.");
  return user;
}

export async function updateProfile(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await signedIn();
    const input = z
      .object({ firstName: text("your first name", 80), lastName: text("your last name", 80), businessName: optionalText(120), phone, countryCode: text("your country", 2), notifyEmail: checkbox, notifySms: checkbox })
      .parse({ notifyEmail: false, notifySms: false, ...formObject(form) });
    await db.update(users).set({ ...input, businessName: input.businessName || null }).where(eq(users.id, user.id));
    return { ok: true, message: "Profile saved." };
  });
}

export async function changePassword(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await signedIn();
    const input = z.object({ current: z.string().min(1, "Enter your current password."), password }).parse(formObject(form));
    if (!(await allowRequest(`password:${user.id}`, 6, 900))) throw new ActionError("Too many attempts. Wait 15 minutes and try again.");
    if (!(await verifyPassword(input.current, user.passwordHash))) return { ok: false, errors: { current: "This is not your current password." } };
    await db.update(users).set({ passwordHash: await hashPassword(input.password) }).where(eq(users.id, user.id));
    await db.delete(sessions).where(and(eq(sessions.userId, user.id), ne(sessions.tokenHash, (await currentSessionHash()) ?? "")));
    await audit(db, actorOf(user), "user.password_changed", "user", user.id);
    return { ok: true, message: "Password changed. Other devices were signed out." };
  });
}

export async function signOutOthers(): Promise<ActionState> {
  return handle(async () => {
    const user = await signedIn();
    await db.delete(sessions).where(and(eq(sessions.userId, user.id), ne(sessions.tokenHash, (await currentSessionHash()) ?? "")));
    return { ok: true, message: "Other devices were signed out." };
  });
}

export async function startMfa(): Promise<ActionState> {
  return handle(async () => {
    const user = await signedIn();
    if (user.mfaEnabled) throw new ActionError("Two-step sign-in is already on.");
    await db.update(users).set({ mfaSecret: encrypt(newTotpSecret()) }).where(eq(users.id, user.id));
    return { ok: true };
  });
}

export async function enableMfa(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await signedIn();
    if (!user.mfaSecret) throw new ActionError("Start the setup again.");
    if (!(await allowRequest(`mfa:${user.id}`, 6, 600))) throw new ActionError("Too many codes tried. Wait 10 minutes and try again.");
    if (!verifyTotp(decrypt(user.mfaSecret), String(form.get("code") ?? ""))) return { ok: false, errors: { code: "That code is not right. Check the newest code in your app." } };
    await db.update(users).set({ mfaEnabled: true }).where(eq(users.id, user.id));
    await audit(db, actorOf(user), "user.mfa_enabled", "user", user.id);
    return { ok: true, message: "Two-step sign-in is on." };
  });
}

export async function disableMfa(_: ActionState, form: FormData): Promise<ActionState> {
  return handle(async () => {
    const user = await signedIn();
    if (!(await allowRequest(`password:${user.id}`, 6, 900))) throw new ActionError("Too many attempts. Wait 15 minutes and try again.");
    if (!(await verifyPassword(String(form.get("current") ?? ""), user.passwordHash))) return { ok: false, errors: { current: "This is not your current password." } };
    await db.update(users).set({ mfaEnabled: false, mfaSecret: null }).where(eq(users.id, user.id));
    await audit(db, actorOf(user), "user.mfa_disabled", "user", user.id);
    return { ok: true, message: "Two-step sign-in is off." };
  });
}
