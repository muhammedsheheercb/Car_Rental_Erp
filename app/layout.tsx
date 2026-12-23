import "./globals.css";
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Plus_Jakarta_Sans } from "next/font/google";
import { getLocale } from "next-intl/server";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-latin",
  display: "swap",
});

const ibmPlexSansArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MUSCAT CARS",
  description: "Oman car rental operations",
  manifest: "/manifest.webmanifest",
  applicationName: "MUSCAT CARS",
  appleWebApp: { capable: true, title: "MUSCAT CARS", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/icon-maskable.svg" },
};
export const viewport: Viewport = { themeColor: "#0d0c0b", colorScheme: "light dark" };
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let locale = "en";
  try {
    locale = (await getLocale()) === "ar" ? "ar" : "en";
  } catch {
    locale = "en";
  }
  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className={`${plusJakartaSans.variable} ${ibmPlexSansArabic.variable}`}
      suppressHydrationWarning
    >
      <body>{children}</body>
    </html>
  );
}
