import type { Metadata } from "next";
import { sendInquiry } from "@/app/actions/public";
import { ActionForm, Input, Select, Submit, Textarea, Trap, TurnstileField } from "@/components/form";
import { Notice, PageHero } from "@/components/ui";
import { LocalizedContent, LocalizedText } from "@/components/localized-text";
import { getUser } from "@/lib/auth";
import { TICKET_CATEGORIES } from "@/lib/status";
import { getSettings } from "@/lib/services/platform";
import { turnstileConfigured } from "@/lib/services/turnstile";

export const metadata: Metadata = { title: "Contact us", description: "Ask about a shipment, a quote, a business account or customs." };

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const [{ category }, settings, user] = await Promise.all([searchParams, getSettings(), getUser()]);
  const phone = settings["company.phone"];
  const lat = Number(settings["company.lat"]);
  const lng = Number(settings["company.lng"]);
  const address = settings["company.address"].trim();
  const coordinates = Number.isFinite(lat) && Number.isFinite(lng) ? `${lat},${lng}` : "";
  const mapQuery = address || coordinates;
  const mapUrl = mapQuery ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}` : null;
  const embedUrl = mapQuery ? `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=15&output=embed` : null;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const antiBotReady = turnstileConfigured();
  const contactAvailable = process.env.NODE_ENV !== "production" || antiBotReady;
  return (
    <LocalizedContent><>
      <PageHero title="Talk to us" intro="Include your tracking number if you have one, and we can start with your shipment in front of us." />
      <section className="wrap grid items-start gap-10 pb-20 lg:grid-cols-[1.5fr_1fr] lg:gap-16">
        {contactAvailable ? (
          <ActionForm action={sendInquiry} reset className="panel space-y-5 p-5 sm:p-8">
            <Trap />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Full name" name="name" autoComplete="name" defaultValue={user ? `${user.firstName} ${user.lastName}` : ""} />
              <Input label="Email" name="email" type="email" autoComplete="email" defaultValue={user?.email} />
              <Input label="Phone (optional)" name="phone" type="tel" autoComplete="tel" defaultValue={user?.phone} />
              <Select label="What is it about?" name="category" placeholder="Choose a category" options={TICKET_CATEGORIES} defaultValue={TICKET_CATEGORIES.includes(category ?? "") ? category : ""} />
              <Input wide label="Subject" name="subject" />
              <Textarea label="Message" name="message" rows={6} />
              <Input wide label="Attachment (optional)" name="attachment" type="file" accept=".pdf,.png,.jpg,.jpeg" hint="PDF, JPG or PNG, up to 5 MB." />
            </div>
            {antiBotReady && siteKey && <TurnstileField siteKey={siteKey} action="contact" />}
            <Submit>Send message</Submit>
          </ActionForm>
        ) : (
          <Notice tone="attention">
            <LocalizedText text="The contact form is temporarily unavailable while security verification is being configured." />{" "}
            <a href={`mailto:${settings["company.email"]}`} className="link">{settings["company.email"]}</a>
          </Notice>
        )}
        <div className="space-y-8">
          <dl className="space-y-6 text-lg">
            <div><dt className="text-base text-muted-deep">Email</dt><dd><a href={`mailto:${settings["company.email"]}`} className="link">{settings["company.email"]}</a></dd></div>
            <div><dt className="text-base text-muted-deep">Phone</dt><dd><a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className="link">{phone}</a></dd></div>
            <div><dt className="text-base text-muted-deep">Hours</dt><dd className="whitespace-pre-line">{settings["company.hours"]}</dd></div>
            <div><dt className="text-base text-muted-deep">Office</dt><dd>{settings["company.address"]}</dd></div>
          </dl>
          {mapUrl && embedUrl && <OfficeMap address={address || coordinates} embedUrl={embedUrl} url={mapUrl} />}
        </div>
      </section>
    </></LocalizedContent>
  );
}

function OfficeMap({ address, embedUrl, url }: { address: string; embedUrl: string; url: string }) {
  return (
    <LocalizedContent><div className="overflow-hidden rounded-card border border-sand bg-white">
      <iframe
        src={embedUrl}
        title={`Google map showing ${address}`}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        allowFullScreen
        className="block aspect-[480/260] w-full border-0"
      />
      <a href={url} target="_blank" rel="noreferrer" className="flex justify-between gap-4 px-4 py-3 text-[15px] font-medium">
        <span>{address}</span><span className="link"><LocalizedText text="Open the map" /></span>
      </a>
    </div></LocalizedContent>
  );
}
