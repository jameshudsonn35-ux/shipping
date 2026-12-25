import { lt } from "drizzle-orm";
import { db } from "@/db";
import { authTokens, rateLimits, sessions } from "@/db/schema";
import { safeEqual } from "@/lib/crypto";
import { syncDueShipments } from "@/lib/services/carriers";
import { processQueue } from "@/lib/services/notify";

export const dynamic = "force-dynamic";

/** Scheduled work: carrier sync fallback, message retries, and cleanup. Call every few minutes. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const [carriers, messages] = await Promise.all([syncDueShipments(), processQueue(100)]);
  const now = new Date();
  await Promise.all([db.delete(sessions).where(lt(sessions.expiresAt, now)), db.delete(authTokens).where(lt(authTokens.expiresAt, now)), db.delete(rateLimits).where(lt(rateLimits.resetAt, now))]);
  return Response.json({ carriers, messages });
}
