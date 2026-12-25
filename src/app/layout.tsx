import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import "@fontsource-variable/manrope";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import { ensureSeeded } from "@/db/seed";
import { LanguageProvider } from "@/components/language-provider";
import { LocalizedText } from "@/components/localized-text";
import { isLocale, type Locale } from "@/lib/i18n";
import { siteUrl } from "@/lib/auth";

export const dynamic = "force-dynamic";

const description = "Book, track and pay for international shipments. Compare services, see every charge before you pay, and follow each confirmed scan.";

const metadata: Metadata = {
  title: { default: "Portolan | International courier and global shipping", template: "%s | Portolan" },
  description,
  openGraph: { type: "website", siteName: "Portolan", title: "Portolan | International courier and global shipping", description, images: ["/images/hero-air.jpg"] },
};

export async function generateMetadata(): Promise<Metadata> {
  return { ...metadata, metadataBase: new URL(await siteUrl()) };
}

export const viewport: Viewport = { themeColor: "#F4EBDD" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [cookieStore] = await Promise.all([cookies(), ensureSeeded()]);
  const cookieLocale = cookieStore.get("NEXT_LOCALE")?.value;
  const locale: Locale = isLocale(cookieLocale) ? cookieLocale : "en";
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <body>
        <LanguageProvider initialLocale={locale}>
          <a href="#main" className="btn btn-ink fixed top-3 left-3 z-50 -translate-y-24 focus:translate-y-0"><LocalizedText text="Skip to content" /></a>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
