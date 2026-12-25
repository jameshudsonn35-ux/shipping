"use client";

import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { LoaderCircle } from "lucide-react";
import { requestQuote } from "@/app/actions/public";
import type { QuoteOption, QuoteResult } from "@/lib/services/pricing";
import { daysRange } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { PACKAGE_CATEGORIES } from "@/lib/status";
import { Input, Select } from "./form";

export type CountryOption = { code: string; name: string; currency: string; origin: boolean; destination: boolean; postalRequired: boolean; callingCode: string };

export const DRAFT_KEY = "portolan-quote";

export function PriceLines({ option }: { option: Pick<QuoteOption, "pricing" | "currency" | "total"> }) {
  const { t } = useTranslation();
  return (
    <dl className="space-y-2 text-[15px]">
      {option.pricing.lines.map((line) => <div key={line.code} className="flex justify-between gap-4"><dt className="text-muted-deep">{line.label}</dt><dd className="shrink-0 font-medium tabular-nums">{formatMoney(line.amount, option.currency)}</dd></div>)}
      <div className="flex justify-between gap-4 border-t border-sand pt-2.5 font-display text-lg font-bold"><dt>{t("Shipping total")}</dt><dd className="tabular-nums">{formatMoney(option.total, option.currency)}</dd></div>
    </dl>
  );
}

export function ImportEstimate({ option, destination }: { option: Pick<QuoteOption, "pricing" | "currency">; destination: string }) {
  const { t } = useTranslation();
  const lines = option.pricing.importEstimate;
  return (
    <div className="rounded-control bg-cream p-4 text-[15px]">
      <p className="font-semibold">{t("Import duty and tax, paid separately")}</p>
      {lines.length ? (
        <>
          <dl className="mt-2 space-y-1">{lines.map((line) => <div key={line.label} className="flex justify-between gap-4"><dt className="text-muted-deep">{t(line.label)}</dt><dd className="font-medium tabular-nums">{t("about")} {formatMoney(line.amount, option.currency)}</dd></div>)}</dl>
          <p className="mt-2 text-sm text-muted-deep">{t("Customs in {{destination}} sets the final amount. It is not included in the shipping total.", { destination })}</p>
        </>
      ) : (
        <p className="mt-1 text-sm text-muted-deep">{t("We have no estimate for these details. Customs in {{destination}} may still charge duty or tax.", { destination })}</p>
      )}
    </div>
  );
}

export function Calculator({ countries, currencies, services, initialService }: { countries: CountryOption[]; currencies: string[]; services: { slug: string; name: string }[]; initialService?: string }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ originCountry: "", originPlace: "", destinationCountry: "", destinationPlace: "", weightKg: "", lengthCm: "", widthCm: "", heightCm: "", quantity: "1", category: "", serviceSlug: initialService ?? "", declaredValue: "", currency: "USD" });
  const [result, setResult] = useState<QuoteResult | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState("");
  const [pending, start] = useTransition();
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => {
    setForm({ ...form, [key]: event.target.value });
    setResult(null);
  };
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: set(key), error: errors[key] });
  const destination = countries.find((country) => country.code === form.destinationCountry)?.name ?? "the destination country";

  function submit(event: FormEvent) {
    event.preventDefault();
    const { weightKg, lengthCm, widthCm, heightCm, quantity, serviceSlug, originPlace, destinationPlace, ...rest } = form;
    const missing: Record<string, string> = {};
    if (!originPlace.trim()) missing.originPlace = t("Enter a city or postal code.");
    if (!destinationPlace.trim()) missing.destinationPlace = t("Enter a city or postal code.");
    start(async () => {
      const response = await requestQuote({ ...rest, serviceSlug: serviceSlug || undefined, packages: [{ quantity, weightKg, lengthCm, widthCm, heightCm }] });
      if (!response.ok || Object.keys(missing).length) {
        const fieldErrors = response.ok ? {} : Object.fromEntries(Object.entries(response.errors ?? {}).map(([key, value]) => [key.replace("packages.0.", ""), value]));
        setErrors({ ...missing, ...fieldErrors });
        setMessage(response.ok || response.errors ? t("Check the highlighted fields.") : t(response.message));
        setResult(null);
        return;
      }
      setErrors({});
      setMessage("");
      setResult(response.quote);
      setSelected(response.quote.options[0]?.slug ?? "");
    });
  }

  const option = result?.options.find((item) => item.slug === selected);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.15fr_1fr]">
      <form onSubmit={submit} noValidate className="panel p-5 sm:p-7">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-4 font-display text-lg font-bold">{t("Route")}</legend>
          <Select label="From" placeholder="Choose a country" options={countries.filter((country) => country.origin).map((country) => ({ value: country.code, label: country.name }))} {...field("originCountry")} />
          <Input label="City or postal code" {...field("originPlace")} />
          <Select label="To" placeholder="Choose a country" options={countries.filter((country) => country.destination).map((country) => ({ value: country.code, label: country.name }))} {...field("destinationCountry")} />
          <Input label="City or postal code" {...field("destinationPlace")} />
        </fieldset>
        <fieldset className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <legend className="mb-4 font-display text-lg font-bold">{t("Package")}</legend>
          <Input label="Weight (kg)" inputMode="decimal" {...field("weightKg")} />
          <Input label="Length (cm)" inputMode="decimal" {...field("lengthCm")} />
          <Input label="Width (cm)" inputMode="decimal" {...field("widthCm")} />
          <Input label="Height (cm)" inputMode="decimal" {...field("heightCm")} />
          <Input label="Pieces" inputMode="numeric" {...field("quantity")} />
          <div className="col-span-2 sm:col-span-3"><Select label="Package type" placeholder="Choose a type" options={PACKAGE_CATEGORIES} {...field("category")} /></div>
        </fieldset>
        <fieldset className="mt-8 grid gap-4 sm:grid-cols-3">
          <legend className="mb-4 font-display text-lg font-bold">{t("Options")}</legend>
          <Select label="Service" placeholder="Show all services" options={services.map((service) => ({ value: service.slug, label: service.name }))} {...field("serviceSlug")} />
          <Input label="Declared value" hint="Optional. Used to estimate duty." inputMode="decimal" {...field("declaredValue")} />
          <Select label="Currency" options={currencies} {...field("currency")} />
        </fieldset>
        <div className="mt-7 flex flex-wrap items-center gap-4">
          <button className="btn btn-accent min-h-12 px-7" disabled={pending}>{pending && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}{t("Calculate price")}</button>
          <p role="alert" className="text-[15px] font-medium text-burnt-deep">{message}</p>
        </div>
      </form>

      <div className="lg:sticky lg:top-24" aria-live="polite" aria-busy={pending}>
        {pending ? (
          <div className="panel animate-pulse space-y-4 p-7" aria-label={t("Loading prices")}><div className="h-6 w-1/2 bg-sand" /><div className="h-20 bg-sand" /><div className="h-20 bg-sand" /></div>
        ) : !result ? (
          <div className="rounded-card bg-ink p-7 text-cream">
            <h2 className="text-xl font-bold">{t("How we work out the weight")}</h2>
            <p className="mt-3 text-cream/75">{t("We charge for the greater of two numbers: what the package weighs, and the space it takes up.")}</p>
            <p className="mt-5 border-t border-cream/15 pt-5 font-display text-lg font-semibold">{t("Length × width × height ÷ divisor = volumetric kg")}</p>
            <p className="mt-2 text-cream/75">{t("Each service has its own divisor, shown with your price.")}</p>
          </div>
        ) : (
          <div className="panel p-5 sm:p-7">
            <h2 className="text-xl font-bold">{t(result.options.length ? "Estimated prices" : "No instant price for this shipment")}</h2>
            <p className="mt-1 text-sm text-muted-deep">{t("Estimates only. Your price is confirmed when you complete the booking.")}</p>
            <div className="mt-5 space-y-2.5">
              {result.options.map((item) => (
                <label key={item.slug} className={`flex cursor-pointer items-center gap-3 rounded-control border p-4 transition ${selected === item.slug ? "border-ink bg-cream/50" : "border-sand hover:border-ink/40"}`}>
                  <input type="radio" name="option" checked={selected === item.slug} onChange={() => setSelected(item.slug)} className="size-4 accent-burnt" />
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{item.name}</span><span className="block text-sm text-muted-deep">{item.method}, {daysRange(item.minDays, item.maxDays)}</span></span>
                  <span className="shrink-0 font-display font-bold tabular-nums">{formatMoney(item.total, item.currency)}</span>
                </label>
              ))}
            </div>
            {option && (
              <div className="mt-6 space-y-5">
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  {[["Actual", option.pricing.actualKg], ["Volumetric", option.pricing.volumetricKg], ["Charged", option.pricing.billableKg]].map(([label, value]) => <div key={label}><dt className="text-muted">{t(label)}</dt><dd className="font-semibold">{Number(value)} kg</dd></div>)}
                </dl>
                <PriceLines option={option} />
                {form.originCountry !== form.destinationCountry && <ImportEstimate option={option} destination={destination} />}
                <Link href="/dashboard/book" onClick={() => sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...form, serviceSlug: option.slug }))} className="btn btn-accent w-full">{t("Book this shipment")}</Link>
              </div>
            )}
            {result.quoteOnly.length > 0 && <p className="mt-5 border-t border-sand pt-4 text-[15px]">{result.quoteOnly.map((item) => item.name).join(", ")} {t("is priced on request.")} <Link href="/contact?category=Quote+request" className="link">{t("Ask for a quote")}</Link></p>}
            {result.excluded.length > 0 && (
              <details className="mt-4 text-sm text-muted-deep"><summary className="font-medium text-ink underline underline-offset-4">{t("Services that do not fit this package")}</summary><ul className="mt-2 space-y-1">{result.excluded.map((item) => <li key={item.name}>{item.name}: {t(item.reason)}</li>)}</ul></details>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
