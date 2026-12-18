"use client";

import { createContext, useContext } from "react";
import { DICTIONARIES, type Dictionary, type Locale } from "@/lib/i18n";

type I18n = { locale: Locale; t: Dictionary };
const I18nContext = createContext<I18n>({ locale: "en", t: DICTIONARIES.en });

// Only the locale crosses from server to client; each dictionary ships once in the client bundle.
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <I18nContext.Provider value={{ locale, t: DICTIONARIES[locale] }}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  return useContext(I18nContext);
}
