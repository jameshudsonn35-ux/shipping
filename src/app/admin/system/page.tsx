import type { Metadata } from "next";
import { asc, count, desc, eq } from "drizzle-orm";
import { removeDemoData } from "@/app/actions/staff";
import { ActionForm, Submit } from "@/components/form";
import { PageHead, Panel, Status } from "@/components/ui";
import { db } from "@/db";
import { carriers, notifications, shipments, webhookEvents } from "@/db/schema";
import { requirePermission, siteUrl } from "@/lib/auth";
import { formatDateTime, humanise } from "@/lib/format";
import { DRIVERS, missingCredentials } from "@/lib/services/carriers";
import { emailConfigured, smsConfigured } from "@/lib/services/notify";
import { cryptoConfigured, paymentMethods, stripeConfigured } from "@/lib/services/payments";
import { turnstileConfigured } from "@/lib/services/turnstile";

export const metadata: Metadata = { title: "Integrations" };

export default async function SystemPage() {
  await requirePermission("config.manage");
  const [base, methods, carrierRows, messages, events, demo] = await Promise.all([siteUrl(), paymentMethods(), db.select().from(carriers).orderBy(asc(carriers.name)), db.select({ status: notifications.status, total: count() }).from(notifications).groupBy(notifications.status), db.select().from(webhookEvents).orderBy(desc(webhookEvents.receivedAt)).limit(8), db.$count(shipments, eq(shipments.isDemo, true))]);
  const services: [string, boolean, string][] = [
    ["Card payments (Stripe)", stripeConfigured(), `Needs STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET. Webhook: ${base}/api/webhooks/stripe`],
    ["Crypto payments (NOWPayments)", cryptoConfigured(), `Needs NOWPAYMENTS_API_KEY and NOWPAYMENTS_IPN_SECRET. Webhook: ${base}/api/webhooks/nowpayments`],
    ["Manual crypto payments", methods.crypto_manual, "Needs MANUAL_CRYPTO_NAME, MANUAL_CRYPTO_WALLET_ADDRESS, MANUAL_CRYPTO_INVOICE_CURRENCY and MANUAL_CRYPTO_PER_FIAT_UNIT. MANUAL_CRYPTO_NETWORK is optional."],
    ["Bank transfer", methods.bank_transfer && !methods.bankIsPlaceholder, "Add your real account in Settings and set the placeholder option to no."],
    ["Email (Resend)", emailConfigured(), "Needs RESEND_API_KEY and a verified EMAIL_FROM sender. Password reset and account alerts depend on it."],
    ["Registration bot protection (Turnstile)", turnstileConfigured(), "Set NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY. Required for registration in production."],
    ["Text messages (Twilio)", smsConfigured(), "Needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM."],
    ["Public address", Boolean(process.env.APP_URL), "Set APP_URL so links in emails and webhooks point to your domain."],
    ["Secret key", Boolean(process.env.APP_SECRET), "Set APP_SECRET. It encrypts two-step sign-in keys."],
    ["Scheduled jobs", Boolean(process.env.CRON_SECRET), `Set CRON_SECRET, then call ${base}/api/cron every 5 to 15 minutes with it as a bearer token.`],
  ];
  return (
    <>
      <PageHead title="Integrations" intro="Credentials are read from environment variables on the server and are never shown here." />
      <div className="space-y-6">
        <Panel title="Services" flush><ul>{services.map(([name, ready, help]) => <li key={name} className="flex flex-wrap items-start justify-between gap-3 border-b border-sand p-5 last:border-0"><div className="min-w-0"><p className="font-semibold">{name}</p>{!ready && <p className="text-[15px] break-words text-muted-deep">{help}</p>}</div><Status value={ready ? "active" : "not_configured"} label={ready ? "Connected" : "Not configured"} /></li>)}</ul></Panel>
        <Panel title="Carriers" flush><table className="rtable"><thead><tr><th>Carrier</th><th>Operated by</th><th>What the integration does</th><th>Missing</th><th>Status</th></tr></thead><tbody>{carrierRows.map((carrier) => { const driver = DRIVERS[carrier.driver]; const missing = missingCredentials(carrier); return <tr key={carrier.id}><td data-label="Carrier" className="font-medium">{carrier.name}</td><td data-label="Operated by">{carrier.ownership === "company" ? "Our company" : "Partner"}</td><td data-label="Capabilities">{driver?.capabilities.length ? humanise(driver.capabilities.join(", ")) : "Not available yet"}</td><td data-label="Missing">{missing.length ? missing.join(", ") : "Nothing"}</td><td data-label="Status"><Status value={!carrier.enabled ? "closed" : carrier.health} label={!carrier.enabled ? "Disabled" : undefined} /></td></tr>; })}</tbody></table></Panel>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title="Messages"><dl className="space-y-2">{messages.map((row) => <div key={row.status} className="flex justify-between"><dt>{row.status === "not_configured" ? "Not sent, channel not connected" : humanise(row.status)}</dt><dd className="font-semibold">{row.total}</dd></div>)}</dl></Panel>
          <Panel title="Latest payment webhooks">{events.length ? <ul className="space-y-2 text-[15px]">{events.map((event) => <li key={event.id} className="flex justify-between gap-4"><span>{humanise(event.provider)}: {event.type}</span><span className="text-muted">{formatDateTime(event.receivedAt)}</span></li>)}</ul> : <p className="text-muted-deep">None received yet.</p>}</Panel>
        </div>
        {demo > 0 && <Panel title="Demonstration data"><p className="mb-4 text-muted-deep">{demo} sample shipments, with their invoices and payments, help you explore the platform. Remove them before going live.</p><ActionForm action={removeDemoData} confirm="Remove all demonstration shipments, invoices and payments?"><Submit className="btn btn-line">Remove demonstration data</Submit></ActionForm></Panel>}
      </div>
    </>
  );
}
