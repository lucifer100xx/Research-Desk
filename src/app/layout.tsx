import type { Metadata, Viewport } from "next";
import { Inter, Lora, Noto_Sans_Bengali } from "next/font/google";
import { ServiceWorker } from "@/components/shell/service-worker";
import { Toaster } from "sonner";
import { getLocale } from "@/server/session";
import { I18nProvider } from "@/components/i18n-provider";
import "./globals.css";

const lora = Lora({ subsets: ["latin"], variable: "--font-lora", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const bengali = Noto_Sans_Bengali({ subsets: ["bengali"], variable: "--font-bengali", display: "swap", weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: { default: "ResearchDesk — Collect. Collaborate. Discover.", template: "%s · ResearchDesk" },
  description:
    "A shared research workspace: collect papers and data, record who found what and why it matters, verify evidence together, and write it up.",
  applicationName: "ResearchDesk",
  appleWebApp: { capable: true, title: "ResearchDesk", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBF9F5" },
    { media: "(prefers-color-scheme: dark)", color: "#1B1714" },
  ],
  width: "device-width",
  initialScale: 1,
};

// Applies the saved theme before first paint so there is no flash.
const themeScript = `(()=>{try{var t=localStorage.getItem('rd-theme')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}})()`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} suppressHydrationWarning className={`${lora.variable} ${inter.variable} ${bengali.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <ServiceWorker />
        <Toaster
          position="bottom-right"
          toastOptions={{
            className: "!bg-card !text-ink !border-line !font-sans !rounded-xl",
          }}
        />
        <script defer src="https://stats.zerostudio.tech/tracker.js" data-site="researchdesk" />
      </body>
    </html>
  );
}
