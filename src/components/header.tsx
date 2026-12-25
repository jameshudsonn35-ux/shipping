"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "./language-switcher";
import { Logo } from "./ui";

type Item = { href: string; label: string };

export function Header({ services, account }: { services: Item[]; account: { label: string; href: string } | null }) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const [scrolled, setScrolled] = useState(false);
  const [openAt, setOpenAt] = useState<string | null>(null);
  const [dropdown, setDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const open = openAt === pathname; // navigating closes the panel
  const overlay = pathname === "/" && !scrolled;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
    document.documentElement.style.overflow = open ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    if (!dropdown) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !dropdownRef.current?.contains(event.target as Node)) setDropdown(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [dropdown]);

  const links: Item[] = [
    { href: "/track", label: "Track Shipment" },
    { href: "/calculator", label: "Shipping Calculator" },
    { href: "/about", label: "About Us" },
    { href: "/contact", label: "Contact Us" },
  ];
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const linkClass = (href: string) =>
    `relative py-2 text-[15px] font-medium transition-opacity hover:opacity-100 ${active(href) ? "opacity-100 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-burnt" : "opacity-85"}`;

  return (
    <header className={`no-print inset-x-0 top-0 z-40 transition-colors duration-300 ${pathname === "/" ? "fixed" : "sticky"} ${overlay ? "text-cream" : "border-b border-sand bg-cream text-ink"}`}>
      <div className="wrap flex h-[72px] items-center justify-between gap-6">
        <Link href="/" aria-label={t("Portolan home")}><Logo /></Link>
        <nav className="hidden items-center gap-7 xl:flex" aria-label="Main">
          <Link href="/" className={linkClass("/")}>{t("Home")}</Link>
          <div ref={dropdownRef} className="relative" onMouseEnter={() => setDropdown(true)} onMouseLeave={() => setDropdown(false)}>
            <button type="button" aria-expanded={dropdown} onClick={() => setDropdown(true)} className={`${linkClass("/services")} inline-flex items-center gap-1`}>
              {t("Shipping Services")} <ChevronDown className={`size-4 transition-transform ${dropdown ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            <div className={`absolute top-full -left-5 w-[520px] pt-3 transition duration-200 ${dropdown ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0"}`}>
              <div className="rounded-card border border-sand bg-white p-3 text-ink shadow-pop">
                <ul className="grid grid-cols-2">
                  {services.map((service) => (
                    <li key={service.href}><Link href={service.href} onClick={() => setDropdown(false)} className="block rounded-control px-3 py-2.5 text-[15px] font-medium hover:bg-cream">{t(service.label)}</Link></li>
                  ))}
                </ul>
                <div className="mt-2 flex gap-6 border-t border-sand px-3 pt-3 pb-1 text-[15px]">
                  <Link href="/services" onClick={() => setDropdown(false)} className="link">{t("Compare all services")}</Link>
                  <Link href="/coverage" onClick={() => setDropdown(false)} className="link">{t("Where we deliver")}</Link>
                </div>
              </div>
            </div>
          </div>
          {links.map((link) => <Link key={link.href} href={link.href} className={linkClass(link.href)}>{t(link.label)}</Link>)}
        </nav>
        <div className="hidden items-center gap-5 xl:flex">
          <LanguageSwitcher overlay={overlay} />
          <Link href={account?.href ?? "/login"} className="text-[15px] font-medium opacity-85 hover:opacity-100">{t(account?.label ?? "Sign In")}</Link>
          <Link href="/dashboard/book" className="btn btn-accent">{t("Book Shipment")}</Link>
        </div>
        <div className="flex items-center gap-2 xl:hidden">
          <LanguageSwitcher overlay={overlay} />
          <Link href="/track" className={`btn btn-sm ${overlay ? "btn-cream" : "btn-line"}`}>{t("Track")}</Link>
          <button type="button" className="grid size-11 place-items-center" aria-label={t("Open menu")} aria-expanded={open} onClick={() => setOpenAt(pathname)}><Menu className="size-6" /></button>
        </div>
      </div>

      <dialog ref={dialog} aria-label={t("Menu")} onClose={() => setOpenAt(null)} onClick={(event) => event.target === event.currentTarget && setOpenAt(null)} className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[min(400px,100vw)] max-w-none bg-cream text-ink backdrop:bg-ink/60 open:panel-in">
        <div className="flex min-h-full flex-col">
          <div className="flex h-[72px] items-center justify-between border-b border-sand px-5">
            <Logo />
            <button type="button" className="grid size-11 place-items-center" aria-label={t("Close menu")} onClick={() => setOpenAt(null)}><X className="size-6" /></button>
          </div>
          <nav className="flex-1 px-5 py-4 font-display text-xl font-semibold" aria-label={t("Mobile")}>
            <Link href="/" className="block border-b border-sand py-3.5">{t("Home")}</Link>
            <details className="group border-b border-sand">
              <summary className="flex items-center justify-between py-3.5">{t("Shipping Services")}<ChevronDown className="size-5 transition-transform group-open:rotate-180" aria-hidden="true" /></summary>
              <ul className="pb-3 font-sans text-base font-medium">
                <li><Link href="/services" className="block py-2.5 text-burnt-deep">{t("Compare all services")}</Link></li>
                {services.map((service) => <li key={service.href}><Link href={service.href} className="block py-2.5">{t(service.label)}</Link></li>)}
              </ul>
            </details>
            {[...links.slice(1), { href: "/coverage", label: "Where We Deliver" }, { href: "/support", label: "Help Center" }].map((link) => (
              <Link key={link.href} href={link.href} className="block border-b border-sand py-3.5">{t(link.label)}</Link>
            ))}
          </nav>
          <div className="grid gap-3 border-t border-sand p-5">
            <Link href="/track" className="btn btn-accent">{t("Track Shipment")}</Link>
            <Link href="/dashboard/book" className="btn btn-ink">{t("Book Shipment")}</Link>
            {account ? (
              <Link href={account.href} className="btn btn-line">{t(account.label)}</Link>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Link href="/login" className="btn btn-line">{t("Sign In")}</Link>
                <Link href="/register" className="btn btn-line">{t("Register")}</Link>
              </div>
            )}
          </div>
        </div>
      </dialog>
    </header>
  );
}
