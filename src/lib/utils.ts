import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, formatDistanceToNowStrict, isValid, parseISO } from "date-fns";
import { bn as bnLocale } from "date-fns/locale/bn";
import { localizeDigits, type Locale } from "@/lib/i18n";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

function toDate(value: string | Date | null | undefined) {
  if (!value) return null;
  const d = typeof value === "string" ? parseISO(value) : value;
  return isValid(d) ? d : null;
}

// Bengali reads day before month.
const BN_PATTERN: Record<string, string> = { "MMM d, yyyy": "d MMM yyyy", "MMM d": "d MMM", "MMMM d, yyyy": "d MMMM yyyy" };

export function formatDate(value: string | Date | null | undefined, pattern = "MMM d, yyyy", locale: Locale = "en") {
  const d = toDate(value);
  if (!d) return "";
  if (locale === "bn") return localizeDigits(format(d, BN_PATTERN[pattern] ?? pattern, { locale: bnLocale }), "bn");
  return format(d, pattern);
}

export function formatShortDate(value: string | Date | null | undefined, locale: Locale = "en") {
  return formatDate(value, "MMM d", locale);
}

export function timeAgo(value: string | Date | null | undefined, locale: Locale = "en") {
  const d = toDate(value);
  if (!d) return "";
  const diff = Date.now() - d.getTime();
  if (locale === "bn") return diff < 45_000 ? "এইমাত্র" : formatDistanceToNowStrict(d, { locale: bnLocale, addSuffix: true });
  if (diff < 45_000) return "just now";
  return `${formatDistanceToNowStrict(d)} ago`;
}

export function initials(name: string | null | undefined, fallback = "?") {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function displayName(p: { full_name?: string | null; email?: string | null } | null | undefined) {
  if (!p) return "Former member";
  return p.full_name?.trim() || p.email?.split("@")[0] || "Unnamed member";
}

export function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function isOverdue(due: string | null | undefined, status?: string) {
  if (!due || status === "completed") return false;
  const d = toDate(due);
  if (!d) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d < today;
}

/** Splits a search snippet that marks hits with [[ ]] into safe text parts. */
export function splitHighlights(snippet: string): { text: string; hit: boolean }[] {
  const parts: { text: string; hit: boolean }[] = [];
  const re = /\[\[(.*?)\]\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(snippet))) {
    if (m.index > last) parts.push({ text: snippet.slice(last, m.index), hit: false });
    parts.push({ text: m[1], hit: true });
    last = m.index + m[0].length;
  }
  if (last < snippet.length) parts.push({ text: snippet.slice(last), hit: false });
  return parts;
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** ISO timestamp for N days before now. Kept out of components so render stays pure. */
export function daysAgoIso(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}
