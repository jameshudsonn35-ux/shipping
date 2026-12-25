"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";

type Slide = { id: string; headline: string; description: string; image: string; imageAlt: string; primaryLabel: string; primaryHref: string; secondaryLabel: string; secondaryHref: string };

export function Hero({ slides }: { slides: Slide[] }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const count = slides.length;
  const go = (target: number) => setIndex((target + count) % count);

  useEffect(() => {
    if (!playing || hovered || count < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setIndex((value) => (value + 1) % count), 7000);
    return () => clearTimeout(timer);
  }, [playing, hovered, count, index]);

  return (
    <section
      className="relative isolate h-[min(86svh,800px)] min-h-[600px] overflow-hidden bg-ink text-cream"
      aria-roledescription="carousel"
      aria-label={t("What we do")}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
    >
      {slides.map((slide, position) => {
        const active = position === index;
        return (
          <div key={slide.id} inert={!active} aria-hidden={!active} aria-roledescription="slide" aria-label={`${position + 1} of ${count}`} className={`absolute inset-0 transition-opacity duration-1000 ${active ? "z-10 opacity-100" : "opacity-0"}`}>
            <Image src={slide.image} alt={t(slide.imageAlt)} fill sizes="100vw" priority={position === 0} className="object-cover object-[72%_50%] sm:object-center" />
            <div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(25_25_25/.88)_8%,rgb(25_25_25/.35)_55%,rgb(25_25_25/.5))] sm:bg-[linear-gradient(100deg,rgb(25_25_25/.86)_12%,rgb(25_25_25/.5)_48%,rgb(25_25_25/.08)_78%),linear-gradient(to_bottom,rgb(25_25_25/.5),transparent_22%)]" />
            <div className="wrap relative flex h-full flex-col justify-end pb-44 sm:justify-center sm:pt-16 sm:pb-24">
              {position === 0 ? <h1 className={HEADLINE}>{t(slide.headline)}</h1> : <p className={HEADLINE}>{t(slide.headline)}</p>}
              <p className="mt-5 max-w-lg text-lg text-cream/85">{t(slide.description)}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href={slide.primaryHref} className="btn btn-accent min-h-12 px-6">{t(slide.primaryLabel)}</Link>
                <Link href={slide.secondaryHref} className="btn btn-cream min-h-12 px-6">{t(slide.secondaryLabel)}</Link>
              </div>
            </div>
          </div>
        );
      })}
      {count > 1 && (
        <div className="wrap absolute inset-x-0 bottom-28 z-20 flex items-center justify-between sm:bottom-24">
          <div className="flex">
            {slides.map((slide, position) => (
              <button key={slide.id} type="button" aria-label={t("Show slide {{number}}", { number: position + 1 })} aria-current={position === index} onClick={() => go(position)} className="group py-4 pr-2">
                <span className={`block h-[3px] transition-all duration-500 ${position === index ? "w-12 bg-burnt" : "w-6 bg-cream/45 group-hover:bg-cream"}`} />
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            {[
              { label: t("Previous slide"), icon: ArrowLeft, run: () => go(index - 1) },
              { label: t("Next slide"), icon: ArrowRight, run: () => go(index + 1) },
            ].map(({ label, icon: Icon, run }) => (
              <button key={label} type="button" aria-label={label} onClick={run} className="grid size-11 place-items-center rounded-control transition hover:bg-cream hover:text-ink"><Icon className="size-5" /></button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

const HEADLINE = "max-w-3xl font-display text-[clamp(2.4rem,5.6vw,4.75rem)] leading-[1.02] font-bold tracking-[-0.035em] text-balance [word-spacing:0.08em]";

export function Testimonials({ items }: { items: { id: string; quote: string; author: string; detail: string }[] }) {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  const item = items[index];
  return (
    <figure className="max-w-4xl" aria-roledescription="carousel" aria-label={t("Customer reviews")}>
      <blockquote className="font-display text-2xl leading-snug font-semibold sm:text-4xl" aria-live="polite">“{t(item.quote)}”</blockquote>
      <figcaption className="mt-6 flex items-center justify-between gap-4">
        <span><strong>{item.author}</strong>{item.detail && <span className="text-muted-deep">, {item.detail}</span>}</span>
        {items.length > 1 && (
          <span className="flex">
            <button type="button" aria-label={t("Previous review")} className="grid size-11 place-items-center" onClick={() => setIndex((index - 1 + items.length) % items.length)}><ArrowLeft className="size-5" /></button>
            <button type="button" aria-label={t("Next review")} className="grid size-11 place-items-center" onClick={() => setIndex((index + 1) % items.length)}><ArrowRight className="size-5" /></button>
          </span>
        )}
      </figcaption>
    </figure>
  );
}
