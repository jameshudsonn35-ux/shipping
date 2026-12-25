"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Menu, X } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { LanguageSwitcher } from "./language-switcher";
import { Logo } from "./ui";

export type NavGroup = { title?: string; items: { href: string; label: string; badge?: number }[] };

export function Shell({ groups, name, role, children }: { groups: NavGroup[]; name: string; role: string; children: ReactNode }) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const all = groups.flatMap((group) => group.items.map((item) => item.href));
  // The most specific matching link is the active one.
  const active = all.filter((href) => pathname === href || pathname.startsWith(`${href}/`)).sort((a, b) => b.length - a.length)[0];
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_1fr]">
      <div className="no-print sticky top-0 z-30 flex h-16 items-center justify-between bg-ink px-5 text-cream lg:hidden">
        <Link href="/" aria-label="Portolan home"><Logo /></Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher overlay />
          <button type="button" className="grid size-11 place-items-center" aria-label={t(open ? "Close menu" : "Open menu")} aria-expanded={open} aria-controls="workspace-nav" onClick={() => setOpenAt(open ? null : pathname)}>{open ? <X className="size-6" /> : <Menu className="size-6" />}</button>
        </div>
      </div>
      <aside id="workspace-nav" className={`no-print z-20 flex-col bg-ink text-cream lg:sticky lg:top-0 lg:flex lg:h-dvh ${open ? "fixed inset-x-0 top-16 bottom-0 flex" : "hidden"}`}>
        <Link href="/" aria-label="Portolan home" className="hidden px-6 pt-7 pb-6 lg:block"><Logo /></Link>
        <div className="hidden lg:block"><LanguageSwitcher variant="workspace" /></div>
        <nav className="flex-1 overflow-y-auto px-3 py-4 lg:py-0" aria-label={t("Workspace")}>
          {groups.map((group, index) => (
            <div key={group.title ?? index} className="mb-5">
              {group.title && <p className="px-3 pb-1.5 text-sm text-cream/50">{t(group.title)}</p>}
              <ul>
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} aria-current={item.href === active ? "page" : undefined} className={`flex min-h-10 items-center justify-between rounded-control border-l-2 px-3 text-[15px] transition ${item.href === active ? "border-burnt bg-cream/10 font-semibold" : "border-transparent text-cream/75 hover:bg-cream/5 hover:text-cream"}`}>
                      {t(item.label)}
                      {item.badge ? <span className="rounded-control bg-burnt px-1.5 py-0.5 text-xs font-bold text-white">{item.badge}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="flex items-center justify-between gap-3 border-t border-cream/15 px-6 py-4">
          <div className="min-w-0"><p className="truncate font-medium">{name}</p><p className="text-sm text-cream/55">{t(role)}</p></div>
          <form action={logout}><button className="text-sm font-medium underline decoration-burnt decoration-2 underline-offset-4">{t("Sign out")}</button></form>
        </div>
      </aside>
      <main id="main" className="min-w-0 px-5 py-7 sm:px-8 sm:py-10 xl:px-12"><div className="mx-auto max-w-[1280px]">{children}</div></main>
    </div>
  );
}
