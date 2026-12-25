"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import { localeOptions } from "@/lib/i18n";
import { useLanguage } from "./language-provider";

type Variant = "header" | "workspace";

export function LanguageSwitcher({ variant = "header", overlay = false }: { variant?: Variant; overlay?: boolean }) {
  const { t } = useTranslation();
  const { locale, setLocale } = useLanguage();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const selected = localeOptions.find((option) => option.code === locale);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const buttonStyle = variant === "workspace"
    ? "w-full justify-start border border-cream/15 bg-cream/5 text-cream hover:bg-cream/10"
    : overlay
      ? "border border-cream/25 text-cream hover:bg-cream/10"
      : "border border-ink/15 text-ink hover:bg-ink/5";

  return (
    <div ref={root} className={`relative ${variant === "workspace" ? "px-4 pb-4" : ""}`}>
      <button
        type="button"
        aria-label={`${t("Language")}: ${selected?.name ?? locale}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`inline-flex h-10 items-center gap-2 rounded-control px-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burnt ${buttonStyle}`}
      >
        <Languages className="size-4 shrink-0" aria-hidden="true" />
        <span>{locale.toUpperCase()}</span>
        <ChevronDown className={`size-3.5 transition-transform ${variant === "workspace" ? "ml-auto" : ""} ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <div className={`absolute top-full z-50 mt-2 w-56 overflow-hidden rounded-card border border-sand bg-white p-1.5 text-ink shadow-pop ${variant === "workspace" ? "left-4" : "right-0"}`}>
          <p className="px-3 py-2 text-xs font-semibold tracking-wide text-muted">{t("Select language")}</p>
          <ul role="menu" aria-label={t("Language")} className="max-h-72 overflow-y-auto">
            {localeOptions.map((option) => (
              <li key={option.code}>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={option.code === locale}
                  onClick={() => {
                    setOpen(false);
                    void setLocale(option.code);
                  }}
                  className={`flex min-h-10 w-full items-center justify-between gap-3 rounded-control px-3 py-2 text-left text-sm transition hover:bg-cream ${option.code === locale ? "font-semibold text-burnt-deep" : ""}`}
                >
                  <span>{option.name}</span>
                  {option.code === locale && <Check className="size-4 shrink-0" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
