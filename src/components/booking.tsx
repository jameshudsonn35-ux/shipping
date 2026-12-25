"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslation } from "react-i18next";
import { Check, LoaderCircle, Plus, Trash2, TriangleAlert } from "lucide-react";
import { submitBooking } from "@/app/actions/customer";
import { requestQuote } from "@/app/actions/public";
import type { QuoteResult } from "@/lib/services/pricing";
import { daysRange, formatDate, isoDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { HANDLING_OPTIONS, PACKAGE_CATEGORIES, PACKAGING_TYPES, PICKUP_WINDOWS } from "@/lib/status";
import { DRAFT_KEY, ImportEstimate, PriceLines, type CountryOption } from "./calculator";
import { Input, Select, Textarea } from "./form";
import { LocalizedContent } from "./localized-text";

type PartyForm = { fullName: string; businessName: string; email: string; phone: string; line1: string; city: string; region: string; postalCode: string; countryCode: string };
export type SavedAddress = PartyForm & { id: string; label: string; type: string };
type Item = { quantity: string; weightKg: string; lengthCm: string; widthCm: string; heightCm: string };
type Dropoff = { id: string; name: string; city: string; address: string; hours: string; countryCode: string };

const STEPS = ["Route", "Sender", "Recipient", "Package", "Service", "Handover", "Review"];
const emptyParty: PartyForm = { fullName: "", businessName: "", email: "", phone: "", line1: "", city: "", region: "", postalCode: "", countryCode: "" };
const emptyItem: Item = { quantity: "1", weightKg: "", lengthCm: "", widthCm: "", heightCm: "" };

export function BookingWizard({ countries, currencies, addresses, dropoffs, profile, staff = false, onAccount = false, rebook }: {
  countries: CountryOption[]; currencies: string[]; addresses: SavedAddress[]; dropoffs: Dropoff[]; profile: Partial<PartyForm>; staff?: boolean; onAccount?: boolean;
  rebook?: { sender: Partial<PartyForm>; recipient: Partial<PartyForm>; description: string; category: string; packagingType: string; items: Item[] };
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const top = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const [sender, setSender] = useState<PartyForm>({ ...emptyParty, ...profile, ...rebook?.sender });
  const [recipient, setRecipient] = useState<PartyForm>({ ...emptyParty, ...rebook?.recipient });
  const [items, setItems] = useState<Item[]>(rebook?.items.length ? rebook.items : [emptyItem]);
  const [detail, setDetail] = useState({ description: rebook?.description ?? "", category: rebook?.category ?? "", packagingType: rebook?.packagingType ?? "", declaredValue: "", deliveryInstructions: "", currency: currencies[0] ?? "USD", customerEmail: "" });
  const [handling, setHandling] = useState<string[]>([]);
  const [shareContact, setShareContact] = useState(true);
  const [saveRecipient, setSaveRecipient] = useState(false);
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [serviceSlug, setServiceSlug] = useState("");
  const [addOns, setAddOns] = useState<string[]>([]);
  const [handover, setHandover] = useState<"pickup" | "dropoff">("pickup");
  const [pickupDate, setPickupDate] = useState("");
  const [pickupWindow, setPickupWindow] = useState("");
  const [dropoffId, setDropoffId] = useState("");
  const [accepted, setAccepted] = useState(false);

  // Continue from a calculator estimate when there is one.
  useEffect(() => {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw || rebook) return;
    sessionStorage.removeItem(DRAFT_KEY);
    try {
      const draft = JSON.parse(raw) as Record<string, string>;
      const isPostal = (value: string) => /\d/.test(value);
      const placed = (value = "") => (isPostal(value) ? { postalCode: value } : { city: value });
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage is only readable after mount
      setSender((value) => ({ ...value, countryCode: draft.originCountry, city: "", postalCode: "", ...placed(draft.originPlace) }));
      setRecipient((value) => ({ ...value, countryCode: draft.destinationCountry, ...placed(draft.destinationPlace) }));
      setItems([{ quantity: draft.quantity, weightKg: draft.weightKg, lengthCm: draft.lengthCm, widthCm: draft.widthCm, heightCm: draft.heightCm }]);
      setDetail((value) => ({ ...value, category: draft.category, declaredValue: draft.declaredValue, currency: draft.currency }));
      setServiceSlug(draft.serviceSlug);
    } catch {
      // An unreadable draft is simply ignored.
    }
  }, [rebook]);

  const country = (code: string) => countries.find((item) => item.code === code);
  const international = sender.countryCode !== recipient.countryCode;
  const option = quote?.options.find((item) => item.slug === serviceSlug);
  const available = dropoffs.filter((place) => place.countryCode === sender.countryCode);
  const pieces = items.reduce((sum, item) => sum + Number(item.quantity), 0);
  const tomorrow = isoDay(1);
  const latest = isoDay(30);

  const loadQuote = async (extras: string[]) => {
    const response = await requestQuote({
      originCountry: sender.countryCode, destinationCountry: recipient.countryCode, category: detail.category, declaredValue: detail.declaredValue, currency: detail.currency, packages: items, addOns: extras,
    });
    if (!response.ok) {
      setMessage(response.message);
      setErrors(response.errors ?? {});
      return false;
    }
    setQuote(response.quote);
    if (!response.quote.options.some((item) => item.slug === serviceSlug)) setServiceSlug(response.quote.options[0]?.slug ?? "");
    return true;
  };

  function validate(current: number): Record<string, string> {
    const found: Record<string, string> = {};
    const need = (key: string, value: string, label: string) => {
      if (!value.trim()) found[key] = t("Enter {{label}}.", { label: t(label) });
    };
    const place = (side: "sender" | "recipient", value: PartyForm) => {
      if (!value.countryCode) found[`${side}.countryCode`] = t("Choose a country.");
      need(`${side}.city`, value.city, "a city");
      const selected = country(value.countryCode);
      if (selected?.postalRequired) need(`${side}.postalCode`, value.postalCode, "a postal code");
    };
    const person = (side: "sender" | "recipient", value: PartyForm) => {
      need(`${side}.fullName`, value.fullName, "a full name");
      need(`${side}.line1`, value.line1, "a street address");
      if (!/^\S+@\S+\.\S+$/.test(value.email)) found[`${side}.email`] = t("Enter a valid email address.");
      if (!/^\+?[0-9][0-9 ()-]{6,19}$/.test(value.phone)) found[`${side}.phone`] = t("Enter a phone number with its country code.");
      place(side, value);
    };
    if (current === 0) {
      place("sender", sender);
      place("recipient", recipient);
    }
    if (current === 1) {
      if (staff && !/^\S+@\S+\.\S+$/.test(detail.customerEmail)) found.customerEmail = t("Enter the customer's account email.");
      person("sender", sender);
    }
    if (current === 2) person("recipient", recipient);
    if (current === 3) {
      need("description", detail.description, "a description of the contents");
      if (!detail.category) found.category = t("Choose a package type.");
      if (!detail.packagingType) found.packagingType = t("Choose the packaging.");
      if (!/^\d{1,9}(\.\d{1,2})?$/.test(detail.declaredValue)) found.declaredValue = detail.category === "Documents" ? t("Enter 0 if the documents have no value.") : t("Enter the value of the contents.");
      items.forEach((item, index) => (Object.keys(item) as (keyof Item)[]).forEach((key) => {
        if (!(Number(item[key]) > 0)) found[`packages.${index}.${key}`] = t("Enter a number.");
      }));
    }
    if (current === 4 && !option) found.service = t("Choose a service.");
    if (current === 5) {
      if (handover === "pickup") {
        if (!pickupDate || pickupDate < tomorrow) found.pickupDate = t("Choose a date from tomorrow.");
        if (!pickupWindow) found.pickupWindow = t("Choose a time window.");
      } else if (!dropoffId) found.dropoff = t("Choose a location.");
    }
    if (current === 6 && !accepted) found.accepted = t("Confirm this before booking.");
    return found;
  }

  const move = (target: number) => {
    setErrors({});
    setMessage("");
    setStep(target);
    top.current?.scrollIntoView({ block: "start" });
    top.current?.focus({ preventScroll: true });
  };

  function next() {
    const found = validate(step);
    if (Object.keys(found).length) {
      setErrors(found);
      setMessage(t("Check the highlighted fields."));
      return;
    }
    if (step === 3) return start(async () => { if (await loadQuote(addOns)) move(4); });
    if (step < 6) return move(step + 1);
    start(async () => {
      const state = await submitBooking({
        sender, recipient, ...detail, shareSenderContact: shareContact, specialHandling: handling, packages: items, serviceSlug, addOns, handover, pickupDate, pickupWindow, dropoffLocationId: dropoffId, expectedTotal: option?.total, accepted, saveRecipient,
      });
      if (state?.redirect) router.push(state.redirect);
      else {
        setMessage(state?.message ? t(state.message) : t("The booking could not be completed."));
        setErrors(state?.errors ?? {});
      }
    });
  }

  const partyFields = (side: "sender" | "recipient", value: PartyForm, update: (value: PartyForm) => void) => {
    const bind = (key: keyof PartyForm) => ({ value: value[key], onChange: (event: { target: { value: string } }) => update({ ...value, [key]: event.target.value }), error: errors[`${side}.${key}`] });
    const saved = addresses.filter((address) => address.countryCode === value.countryCode);
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {saved.length > 0 && (
          <Select wide label="Use a saved address" placeholder="Choose an address" defaultValue="" options={saved.map((address) => ({ value: address.id, label: `${address.label}: ${address.fullName}, ${address.city}` }))}
            onChange={(event) => { const found = saved.find((address) => address.id === event.target.value); if (found) { const { id: _id, label: _label, type: _type, ...party } = found; update(party); } }} />
        )}
        <Input label="Full name" autoComplete="name" {...bind("fullName")} />
        <Input label="Business name (optional)" {...bind("businessName")} />
        <Input label="Email" type="email" {...bind("email")} />
        <Input label="Phone" type="tel" placeholder={`${country(value.countryCode)?.callingCode ?? "+"} …`} {...bind("phone")} />
        <Input wide label={side === "sender" ? "Pickup address" : "Delivery address"} autoComplete="street-address" {...bind("line1")} />
        <Input label="City" {...bind("city")} />
        <Input label={`Postal code${country(value.countryCode)?.postalRequired ? "" : " (optional)"}`} {...bind("postalCode")} />
        <Input label="State or region (optional)" {...bind("region")} />
        <Input label="Country" value={country(value.countryCode)?.name ?? ""} readOnly hint="Change it in the Route step." />
      </div>
    );
  };

  const setItem = (index: number, key: keyof Item, value: string) => setItems(items.map((item, position) => (position === index ? { ...item, [key]: value } : item)));

  return (
    <LocalizedContent>
    <div ref={top} tabIndex={-1} className="scroll-mt-24 outline-none">
      <ol className="mb-6 flex gap-1.5" aria-label={t("Booking steps")}>
        {STEPS.map((name, index) => (
          <li key={name} className="flex-1" aria-current={index === step ? "step" : undefined}>
            <button type="button" disabled={index >= step || pending} onClick={() => move(index)} className="w-full text-left disabled:cursor-default">
              <span className={`block h-1 transition-colors ${index < step ? "bg-ink" : index === step ? "bg-burnt" : "bg-sand"}`} />
              <span className={`mt-2 hidden items-center gap-1 text-sm md:flex ${index === step ? "font-bold" : index < step ? "font-medium" : "text-muted"}`}>{index < step && <Check className="size-3.5" aria-hidden="true" />}{t(name)}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="panel p-5 sm:p-8">
        <p className="text-sm text-muted-deep md:hidden">{t("Step {{step}} of {{steps}}", { step: step + 1, steps: STEPS.length })}</p>
        <h2 className="mb-6 text-2xl font-bold">{t(["Where is it going?", "Who is sending it?", "Who will receive it?", "What are you sending?", "Choose a service", "How will you hand it over?", "Check and confirm"][step])}</h2>

        {step === 0 && (
          <div className="grid gap-8 md:grid-cols-2">
            {(["sender", "recipient"] as const).map((side) => {
              const value = side === "sender" ? sender : recipient;
              const update = side === "sender" ? setSender : setRecipient;
              return (
                <fieldset key={side} className="space-y-4">
                  <legend className="mb-3 font-display text-lg font-bold">{t(side === "sender" ? "From" : "To")}</legend>
                  <Select label="Country" placeholder="Choose a country" options={countries.filter((item) => (side === "sender" ? item.origin : item.destination)).map((item) => ({ value: item.code, label: item.name }))} value={value.countryCode} onChange={(event) => update({ ...value, countryCode: event.target.value })} error={errors[`${side}.countryCode`]} />
                  <Input label="City" value={value.city} onChange={(event) => update({ ...value, city: event.target.value })} error={errors[`${side}.city`]} />
                  <Input label={`Postal code${country(value.countryCode)?.postalRequired === false ? " (optional)" : ""}`} value={value.postalCode} onChange={(event) => update({ ...value, postalCode: event.target.value })} error={errors[`${side}.postalCode`]} />
                </fieldset>
              );
            })}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            {staff && <Input label="Customer account email" hint="The shipment and its invoice belong to this customer." type="email" value={detail.customerEmail} onChange={(event) => setDetail({ ...detail, customerEmail: event.target.value })} error={errors.customerEmail} />}
            {partyFields("sender", sender, setSender)}
            <label className="flex items-start gap-2.5"><input type="checkbox" checked={shareContact} onChange={(event) => setShareContact(event.target.checked)} className="mt-1 size-[18px] accent-burnt" /><span>{t("Let the recipient see my phone and email after they confirm who they are")}</span></label>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            {partyFields("recipient", recipient, setRecipient)}
            <Textarea label="Delivery instructions (optional)" rows={2} maxLength={300} value={detail.deliveryInstructions} onChange={(event) => setDetail({ ...detail, deliveryInstructions: event.target.value })} />
            {!staff && <label className="flex items-start gap-2.5"><input type="checkbox" checked={saveRecipient} onChange={(event) => setSaveRecipient(event.target.checked)} className="mt-1 size-[18px] accent-burnt" /><span>{t("Save this address for next time")}</span></label>}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-7">
            <div className="flex gap-3 rounded-control bg-burnt-wash p-4"><TriangleAlert className="mt-0.5 size-5 shrink-0 text-burnt" aria-hidden="true" /><p>{t("Batteries, liquids, medicine and food have special rules, and some goods are never accepted.")} <Link href="/policies/restricted-items" target="_blank" className="link">{t("Check the restricted items")}</Link></p></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input wide label="Contents" hint="Be precise, for example “cotton shirts, 4 pieces”. Customs reads this." value={detail.description} onChange={(event) => setDetail({ ...detail, description: event.target.value })} error={errors.description} />
              <Select label="Package type" placeholder="Choose a type" options={PACKAGE_CATEGORIES} value={detail.category} onChange={(event) => setDetail({ ...detail, category: event.target.value })} error={errors.category} />
              <Select label="Packaging" placeholder="Choose packaging" options={PACKAGING_TYPES} value={detail.packagingType} onChange={(event) => setDetail({ ...detail, packagingType: event.target.value })} error={errors.packagingType} />
              <Input label="Declared value" inputMode="decimal" value={detail.declaredValue} onChange={(event) => setDetail({ ...detail, declaredValue: event.target.value })} error={errors.declaredValue} />
              <Select label="Currency" options={currencies} value={detail.currency} onChange={(event) => setDetail({ ...detail, currency: event.target.value })} />
            </div>
            <div className="space-y-3">
              <h3 className="text-lg font-bold">{t("Size and weight")}</h3>
              {items.map((item, index) => (
                <fieldset key={index} className="grid grid-cols-2 gap-3 rounded-control border border-sand p-4 sm:grid-cols-[repeat(5,1fr)_44px]">
                  <legend className="sr-only">{t("Package {{number}}", { number: index + 1 })}</legend>
                  {([["quantity", "Pieces"], ["weightKg", "Weight each (kg)"], ["lengthCm", "Length (cm)"], ["widthCm", "Width (cm)"], ["heightCm", "Height (cm)"]] as const).map(([key, label]) => <Input key={key} label={label} inputMode="decimal" value={item[key]} onChange={(event) => setItem(index, key, event.target.value)} error={errors[`packages.${index}.${key}`]} />)}
                  {items.length > 1 && <button type="button" aria-label={t("Remove package {{number}}", { number: index + 1 })} onClick={() => setItems(items.filter((_, position) => position !== index))} className="grid size-11 place-items-center self-end text-muted-deep hover:text-burnt-deep"><Trash2 className="size-5" /></button>}
                </fieldset>
              ))}
              {items.length < 20 && <button type="button" onClick={() => setItems([...items, emptyItem])} className="btn btn-line btn-sm"><Plus className="size-4" aria-hidden="true" />{t("Add another size")}</button>}
            </div>
            <fieldset>
              <legend className="mb-3 text-lg font-bold font-display">{t("Special handling (optional)")}</legend>
              <div className="flex flex-wrap gap-x-6 gap-y-3">{HANDLING_OPTIONS.map((name) => <label key={name} className="flex items-center gap-2"><input type="checkbox" className="size-[18px] accent-burnt" checked={handling.includes(name)} onChange={(event) => setHandling(event.target.checked ? [...handling, name] : handling.filter((value) => value !== name))} />{t(name)}</label>)}</div>
            </fieldset>
          </div>
        )}

        {step === 4 && quote && (
          <div className="space-y-6">
            {quote.options.length === 0 ? (
              <div className="rounded-control border border-sand p-5"><p className="font-semibold">{t("No service can be booked online for these details.")}</p><ul className="mt-2 text-muted-deep">{quote.excluded.map((item) => <li key={item.name}>{item.name}: {t(item.reason)}</li>)}</ul><Link href="/contact?category=Quote+request" className="link mt-3 inline-block">{t("Ask for a quote")}</Link></div>
            ) : (
              <div className="space-y-2.5">
                {quote.options.map((item) => (
                  <label key={item.slug} className={`flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 rounded-control border p-4 transition sm:p-5 ${serviceSlug === item.slug ? "border-ink bg-cream/50" : "border-sand hover:border-ink/40"}`}>
                    <input type="radio" name="service" checked={serviceSlug === item.slug} onChange={() => setServiceSlug(item.slug)} className="size-4 accent-burnt" />
                    <span className="min-w-0 flex-1 basis-52"><span className="block font-display text-lg font-bold">{item.name}</span><span className="block text-muted-deep">{t("{{method}}, {{days}} (estimate). Scan tracking included.", { method: item.method, days: daysRange(item.minDays, item.maxDays) })}</span></span>
                    <span className="font-display text-xl font-bold tabular-nums">{formatMoney(item.total, item.currency)}</span>
                  </label>
                ))}
              </div>
            )}
            {option && option.addOns.length > 0 && (
              <fieldset>
                <legend className="mb-3 font-display text-lg font-bold">{t("Extras")}</legend>
                <div className="space-y-3">
                  {option.addOns.map((extra) => (
                    <label key={extra.code} className="flex items-start gap-3">
                      <input type="checkbox" disabled={pending} className="mt-1 size-[18px] accent-burnt" checked={addOns.includes(extra.code)} onChange={(event) => { const updated = event.target.checked ? [...addOns, extra.code] : addOns.filter((code) => code !== extra.code); setAddOns(updated); start(async () => { await loadQuote(updated); }); }} />
                      <span className="flex-1"><span className="font-medium">{extra.name}</span><span className="block text-sm text-muted-deep">{extra.description}</span></span>
                      <span className="font-medium tabular-nums">{formatMoney(extra.amount, option.currency)}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          </div>
        )}

        {step === 5 && (
          <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2">
              {([["pickup", "Schedule a pickup", t("A courier collects from {{place}}.", { place: sender.line1 || sender.city })], ["dropoff", "Drop it off", available.length ? t("Bring it to one of our counters.") : t("No counters in {{country}} yet.", { country: country(sender.countryCode)?.name ?? "" })]] as const).map(([key, title, body]) => (
                <label key={key} className={`flex cursor-pointer gap-3 rounded-control border p-5 ${handover === key ? "border-ink bg-cream/50" : "border-sand"} ${key === "dropoff" && !available.length ? "opacity-60" : ""}`}>
                  <input type="radio" name="handover" disabled={key === "dropoff" && !available.length} checked={handover === key} onChange={() => setHandover(key)} className="mt-1 size-4 accent-burnt" /><span><span className="block font-bold">{t(title)}</span><span className="text-muted-deep">{body}</span></span>
                </label>
              ))}
            </div>
            {handover === "pickup" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Pickup date" type="date" min={tomorrow} max={latest} value={pickupDate} onChange={(event) => setPickupDate(event.target.value)} error={errors.pickupDate} />
                <Select label="Time window" placeholder="Choose a window" options={PICKUP_WINDOWS} value={pickupWindow} onChange={(event) => setPickupWindow(event.target.value)} error={errors.pickupWindow} />
              </div>
            ) : (
              <fieldset className="space-y-2.5">
                <legend className="sr-only">Drop-off location</legend>
                {available.map((place) => <label key={place.id} className={`flex cursor-pointer gap-3 rounded-control border p-4 ${dropoffId === place.id ? "border-ink" : "border-sand"}`}><input type="radio" name="dropoff" checked={dropoffId === place.id} onChange={() => setDropoffId(place.id)} className="mt-1 size-4 accent-burnt" /><span><strong>{place.name}</strong><span className="block text-muted-deep">{place.address}, {place.city}</span><span className="block text-sm text-muted">{place.hours}</span></span></label>)}
                {errors.dropoff && <p className="text-sm font-medium text-burnt-deep">{errors.dropoff}</p>}
              </fieldset>
            )}
          </div>
        )}

        {step === 6 && option && (
          <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
            <dl className="space-y-5">
              {([
                ["Sender", 1, <>{sender.fullName}{sender.businessName && `, ${sender.businessName}`}<br />{sender.line1}, {sender.city} {sender.postalCode}, {country(sender.countryCode)?.name}</>],
                ["Recipient", 2, <>{recipient.fullName}{recipient.businessName && `, ${recipient.businessName}`}<br />{recipient.line1}, {recipient.city} {recipient.postalCode}, {country(recipient.countryCode)?.name}</>],
                ["Package", 3, <>{detail.description}<br />{t("{{pieces}} {{piece}}, charged as {{weight}} kg", { pieces, piece: t(pieces === 1 ? "piece" : "pieces"), weight: Number(option.pricing.billableKg) })}</>],
                ["Service", 4, <>{option.name}, {daysRange(option.minDays, option.maxDays)} (estimate)</>],
                ["Handover", 5, handover === "pickup" ? t("Pickup on {{date}}, {{window}}", { date: formatDate(pickupDate), window: pickupWindow }) : t("Drop-off at {{place}}", { place: available.find((place) => place.id === dropoffId)?.name ?? "" })],
              ] as const).map(([label, target, body]) => (
                <div key={label} className="border-b border-sand pb-4 last:border-0"><dt className="flex justify-between text-sm text-muted">{label}<button type="button" className="link text-sm" onClick={() => move(target)}>Change<span className="sr-only"> {label.toLowerCase()}</span></button></dt><dd className="mt-1 font-medium">{body}</dd></div>
              ))}
            </dl>
            <div className="space-y-5">
              <PriceLines option={option} />
              {international && <ImportEstimate option={option} destination={country(recipient.countryCode)?.name ?? "the destination"} />}
              <div>
                <label className="flex items-start gap-2.5"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} className="mt-1 size-[18px] accent-burnt" /><span>{t("The package contains no prohibited items, the description and value are correct, and I accept the")} <Link href="/policies/terms" target="_blank" className="link">{t("terms")}</Link>.</span></label>
                {errors.accepted && <p className="mt-1 text-sm font-medium text-burnt-deep">{errors.accepted}</p>}
              </div>
              <p className="text-sm text-muted-deep">{t(staff ? "The booking is confirmed once the customer pays, or immediately for account customers." : onAccount ? "Your account is approved for invoiced billing, so the booking is confirmed right away." : "You pay on the next page. The tracking number is issued once the payment is verified.")}</p>
            </div>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-sand pt-6">
          {step > 0 && <button type="button" className="btn btn-line" onClick={() => move(step - 1)} disabled={pending}>{t("Back")}</button>}
          <button type="button" className={`btn ${step === 6 ? "btn-accent" : "btn-ink"} ml-auto`} onClick={next} disabled={pending}>
            {pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
            {step === 6 ? (onAccount || staff ? t("Confirm booking") : t("Confirm and pay")) : step === 3 ? t("See prices") : t("Continue")}
          </button>
          <p role="alert" className={message ? "w-full text-[15px] font-medium text-burnt-deep" : "hidden"}>{message}</p>
        </div>
      </div>
    </div>
    </LocalizedContent>
  );
}
