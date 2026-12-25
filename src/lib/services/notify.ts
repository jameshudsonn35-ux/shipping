import "server-only";
import { and, asc, eq, inArray, lt } from "drizzle-orm";
import { Resend } from "resend";
import { db } from "@/db";
import { notifications, notificationTemplates, shipments, users, type User } from "@/db/schema";
import { getSettings } from "@/lib/services/platform";

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
export const smsConfigured = () => Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function brandedHtml(title: string, body: string, siteName: string, link?: string | null, linkLabel = "Open") {
  const safeLink = link ? new URL(link) : null;
  if (safeLink && !["http:", "https:"].includes(safeLink.protocol)) throw new Error("Email action link must use HTTP or HTTPS.");
  return `<!doctype html><html><body style="margin:0;background:#F4EBDD;padding:32px 16px;font-family:Arial,sans-serif;color:#191919">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #E6DED1"><tr><td style="background:#191919;color:#F4EBDD;padding:20px 28px;font-size:18px;font-weight:700">${escapeHtml(siteName)}</td></tr>
<tr><td style="padding:28px"><h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(title)}</h1><p style="font-size:15px;line-height:1.6;margin:0 0 20px">${escapeHtml(body).replace(/\r?\n/g, "<br>")}</p>
${safeLink ? `<a href="${escapeHtml(safeLink.toString())}" style="display:inline-block;background:#C65D32;color:#fff;text-decoration:none;padding:12px 20px;font-weight:600">${escapeHtml(linkLabel)}</a>` : ""}</td></tr>
<tr><td style="padding:0 28px 24px;color:#68645E;font-size:12px;line-height:1.5">This message was sent by ${escapeHtml(siteName)}. If you did not expect it, you can ignore this email.</td></tr></table></body></html>`;
}

export async function sendEmail(to: string, title: string, body: string, link?: string | null, linkLabel = "Open") {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) throw new Error("Email sending requires RESEND_API_KEY and EMAIL_FROM.");

  const siteName = (await getSettings())["company.name"];
  const actionLink = link ? new URL(link).toString() : "";
  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from,
    to: [to],
    subject: title.replace(/[\r\n]+/g, " ").trim(),
    html: brandedHtml(title, body, siteName, link, linkLabel),
    text: `${title}\n\n${body}${actionLink ? `\n\n${linkLabel}: ${actionLink}` : ""}`,
  });
  if (error) throw new Error(`Resend failed to send email: ${error.message}`);
}

const fill = (text: string, vars: Record<string, string>) =>
  text.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const value = vars[key];
    if (value === undefined) throw new Error(`Email template is missing a value for {{${key}}}.`);
    return value;
  });

export async function sendTemplateEmail(
  to: string,
  templateKey: string,
  vars: Record<string, string> = {},
  link?: string | null,
  linkLabel?: string,
) {
  const [template] = await db.select().from(notificationTemplates).where(eq(notificationTemplates.key, templateKey));
  if (!template || !template.active) throw new Error(`Email template "${templateKey}" is missing or inactive.`);
  await sendEmail(to, fill(template.subject, vars), fill(template.body, vars), link, linkLabel);
}

async function sendSms(to: string, body: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}` },
    body: new URLSearchParams({ To: to, From: process.env.TWILIO_FROM!, Body: body }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`SMS provider returned ${response.status}`);
}

/** Outbox worker. Rows are claimed first so two workers never send the same message. */
export async function processQueue(limit = 25) {
  const due = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.status, "queued"), lt(notifications.attempts, 3)))
    .orderBy(asc(notifications.createdAt))
    .limit(limit);
  let sent = 0;
  for (const row of due) {
    const [claimed] = await db
      .update(notifications)
      .set({ status: "sending", attempts: row.attempts + 1 })
      .where(and(eq(notifications.id, row.id), eq(notifications.status, "queued")))
      .returning({ id: notifications.id });
    if (!claimed || !row.address) continue;
    try {
      const link = row.href && process.env.APP_URL ? `${process.env.APP_URL.replace(/\/$/, "")}${row.href}` : null;
      if (row.channel === "email") await sendEmail(row.address, row.title, row.body, link);
      else await sendSms(row.address, `${row.title}. ${row.body}`);
      await db.update(notifications).set({ status: "sent", error: null }).where(eq(notifications.id, row.id));
      sent += 1;
    } catch (error) {
      const failed = row.attempts + 1 >= 3;
      await db
        .update(notifications)
        .set({ status: failed ? "failed" : "queued", error: error instanceof Error ? error.message : "Unknown error" })
        .where(eq(notifications.id, row.id));
    }
  }
  return sent;
}

type Message = { title: string; body: string; href?: string; shipmentId?: string };

export async function notifyUser(user: Pick<User, "id" | "email" | "phone" | "notifyEmail" | "notifySms">, message: Message) {
  const base = { title: message.title, body: message.body, href: message.href, shipmentId: message.shipmentId };
  const rows: (typeof notifications.$inferInsert)[] = [{ ...base, userId: user.id, channel: "in_app", status: "delivered" }];
  if (user.notifyEmail) rows.push({ ...base, userId: user.id, channel: "email", address: user.email, status: emailConfigured() ? "queued" : "not_configured" });
  if (user.notifySms && user.phone) rows.push({ ...base, userId: user.id, channel: "sms", address: user.phone, status: smsConfigured() ? "queued" : "not_configured" });
  await db.insert(notifications).values(rows);
}

/**
 * Sends a templated shipment message to the account holder and, for messages that concern
 * them, the recipient. A failure here must never undo the shipment or payment change.
 */
export async function notifyShipment(shipmentId: string, templateKey: string, extra: Record<string, string> = {}, href?: string) {
  try {
    const [template] = await db.select().from(notificationTemplates).where(eq(notificationTemplates.key, templateKey));
    if (!template?.active) return;
    const [row] = await db.select({ shipment: shipments, owner: users }).from(shipments).leftJoin(users, eq(users.id, shipments.userId)).where(eq(shipments.id, shipmentId));
    if (!row) return;
    const { shipment, owner } = row;
    const vars = {
      reference: shipment.reference,
      tracking: shipment.trackingNumber ?? shipment.reference,
      sender: shipment.sender.fullName,
      recipient: shipment.recipient.fullName,
      destination: shipment.recipient.city,
      ...extra,
    };
    const title = fill(template.subject, vars);
    const body = fill(template.body, vars);
    if (owner) await notifyUser(owner, { title, body, shipmentId, href: `/dashboard/shipments/${shipment.id}` });
    const recipientEmail = shipment.recipient.email;
    if (recipientEmail && recipientEmail !== owner?.email && shipment.trackingNumber && !shipment.isDemo) {
      await db.insert(notifications).values({
        shipmentId,
        channel: "email",
        address: recipientEmail,
        title,
        body,
        href: href ?? `/track/${shipment.trackingNumber}`,
        status: emailConfigured() ? "queued" : "not_configured",
      });
    }
    await processQueue();
  } catch (error) {
    console.error("notification failed", templateKey, error);
  }
}

export async function markRead(userId: string, ids?: string[]) {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, userId), eq(notifications.channel, "in_app"), ids ? inArray(notifications.id, ids) : undefined));
}
