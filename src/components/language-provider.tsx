"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import i18next from "i18next";
import { initReactI18next, I18nextProvider } from "react-i18next";
import { isLocale, locales, resources, type Locale } from "@/lib/i18n";

type LanguageContextValue = { locale: Locale; setLocale: (locale: Locale) => Promise<void> };

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children, initialLocale }: { children: ReactNode; initialLocale: Locale }) {
  const [instance] = useState(() => {
    const created = i18next.createInstance();
    void created.use(initReactI18next).init({
      resources,
      lng: initialLocale,
      fallbackLng: "en",
      supportedLngs: [...locales],
      initAsync: false,
      interpolation: { escapeValue: false },
      react: { useSuspense: false },
    });
    return created;
  });
  const [locale, setCurrentLocale] = useState(initialLocale);

  const setLocale = useCallback(async (nextLocale: Locale) => {
    if (!isLocale(nextLocale)) throw new Error(`Unsupported language: ${nextLocale}`);
    await instance.changeLanguage(nextLocale);
    setCurrentLocale(nextLocale);
    document.documentElement.lang = nextLocale;
    document.documentElement.dir = nextLocale === "ar" ? "rtl" : "ltr";
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `NEXT_LOCALE=${encodeURIComponent(nextLocale)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  }, [instance]);

  return (
    <LanguageContext.Provider value={{ locale, setLocale }}>
      <I18nextProvider i18n={instance}>{children}</I18nextProvider>
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used within a LanguageProvider");
  return value;
}
