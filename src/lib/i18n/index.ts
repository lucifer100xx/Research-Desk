import { en, type Dictionary, type Plural } from "./en";
import { bn } from "./bn";

export type { Dictionary, Plural };
export type Locale = "en" | "bn";
export const LOCALES: { value: Locale; label: string }[] = [
  { value: "en", label: "English" },
  { value: "bn", label: "বাংলা (Bengali)" },
];

export const DICTIONARIES: Record<Locale, Dictionary> = { en, bn };

export function getDictionary(locale: string | undefined | null): Dictionary {
  return DICTIONARIES[(locale as Locale) ?? "en"] ?? en;
}

export function isLocale(v: unknown): v is Locale {
  return v === "en" || v === "bn";
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Writes ASCII digits in the locale's own numerals. */
export function localizeDigits(s: string, locale: Locale): string {
  return locale === "bn" ? s.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]) : s;
}

export function num(n: number | null | undefined, locale: Locale): string {
  return localizeDigits(String(n ?? 0), locale);
}

/** Fills `{key}` slots. Numbers are written in the locale's numerals. */
export function fmt(template: string, vars: Record<string, string | number | null | undefined>, locale: Locale = "en"): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = vars[k];
    if (v == null) return "";
    return typeof v === "number" ? num(v, locale) : v;
  });
}

export function plural(p: Plural, n: number | null | undefined, locale: Locale): string {
  const count = n ?? 0;
  return fmt(count === 1 ? p[0] : p[1], { n: count }, locale);
}
