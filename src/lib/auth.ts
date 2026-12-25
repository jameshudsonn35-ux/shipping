import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits, roles, sessions, users, type User } from "@/db/schema";
import { randomToken, sha256 } from "./crypto";

const COOKIE = "portolan_session";
const LIFETIME_MS = 1000 * 60 * 60 * 24 * 7;

export const PERMISSIONS: Record<string, string> = {
  "shipments.view": "View shipments",
  "shipments.manage": "Create, edit and update shipments",
  "customers.view": "View customers",
  "customers.manage": "Manage customer accounts",
  "payments.view": "View payments and invoices",
  "payments.verify": "Verify manual payments and process refunds",
  "charges.manage": "Raise and void shipment charges",
  "support.manage": "Handle support tickets",
  "config.manage": "Manage shipping configuration and pricing",
  "content.manage": "Manage website content",
  "staff.manage": "Manage staff, couriers and roles",
  "reports.view": "View and export reports",
  "audit.view": "View the audit log",
  "courier.work": "Work on assigned pickups and deliveries",
};

export type SessionUser = User & { permissions: string[]; isStaff: boolean };

/**
 * Over HTTPS the cookie is partitioned per top-level site, so a cross-site page can never
 * reuse a session opened on this site. Server Actions additionally verify the Origin header.
 */
export async function cookieOptions(maxAgeSeconds: number) {
  const https = (await headers()).get("x-forwarded-proto")?.split(",")[0] === "https";
  return https
    ? ({ httpOnly: true, secure: true, sameSite: "none", partitioned: true, path: "/", maxAge: maxAgeSeconds } as const)
    : ({ httpOnly: true, secure: false, sameSite: "lax", path: "/", maxAge: maxAgeSeconds } as const);
}

export async function createSession(userId: string, mfaPending: boolean) {
  const token = randomToken();
  const requestHeaders = await headers();
  const ipAddress = await clientIp();
  const userAgent = requestHeaders.get("user-agent")?.slice(0, 200) ?? "";
  const lifetime = mfaPending ? 1000 * 60 * 10 : LIFETIME_MS;
  const [knownSession] = await db
    .select({ tokenHash: sessions.tokenHash })
    .from(sessions)
    .where(and(
      eq(sessions.userId, userId),
      eq(sessions.ipAddress, ipAddress),
      eq(sessions.userAgent, userAgent),
      gt(sessions.expiresAt, new Date()),
    ))
    .limit(1);
  await db.insert(sessions).values({
    tokenHash: sha256(token),
    userId,
    mfaPending,
    ipAddress,
    userAgent,
    expiresAt: new Date(Date.now() + lifetime),
  });
  (await cookies()).set(COOKIE, token, await cookieOptions(lifetime / 1000));
  return { knownDevice: Boolean(knownSession) };
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  jar.set(COOKIE, "", await cookieOptions(0));
}

export async function currentSessionHash() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? sha256(token) : null;
}

const loadSession = cache(async () => {
  const hash = await currentSessionHash();
  if (!hash) return null;
  const [row] = await db
    .select({ user: users, role: roles, mfaPending: sessions.mfaPending })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(roles, eq(roles.key, users.role))
    .where(and(eq(sessions.tokenHash, hash), gt(sessions.expiresAt, new Date())));
  if (!row || row.user.status !== "active") return null;
  return row;
});

export async function getUser(): Promise<SessionUser | null> {
  const row = await loadSession();
  if (!row || row.mfaPending) return null;
  return { ...row.user, permissions: row.role.permissions, isStaff: row.role.isStaff };
}

export async function getMfaPendingUser(): Promise<User | null> {
  const row = await loadSession();
  return row?.mfaPending ? row.user : null;
}

export async function requireUser(next = "/dashboard"): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export const can = (user: { permissions: string[] } | null, permission: string) => Boolean(user?.permissions.includes(permission));

/** Page-level guard: hides the page entirely from people without the permission. */
export async function requirePermission(permission: string): Promise<SessionUser> {
  const user = await requireUser("/admin");
  if (!can(user, permission)) notFound();
  return user;
}

export class ActionError extends Error {}

/** Action-level guard. */
export async function authorize(permission: string): Promise<SessionUser> {
  const user = await getUser();
  if (!user) throw new ActionError("Your session has ended. Sign in again.");
  if (!can(user, permission)) throw new ActionError("You do not have permission to do this.");
  return user;
}

export async function clientIp() {
  const requestHeaders = await headers();
  return requestHeaders.get("x-forwarded-for")?.split(",")[0].trim() || requestHeaders.get("x-real-ip") || "local";
}

/** Fixed-window limiter stored in PostgreSQL so it holds across instances. */
export async function allowRequest(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const resetAt = new Date(Date.now() + windowSeconds * 1000);
  const [row] = await db
    .insert(rateLimits)
    .values({ key: bucket, count: 1, resetAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.resetAt} < now() then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${rateLimits.resetAt} < now() then excluded.reset_at else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return row.count <= limit;
}

export async function siteUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const proto = requestHeaders.get("x-forwarded-proto")?.split(",")[0] ?? "http";
  return `${proto}://${host}`;
}
