import "./globals.css";
import Providers from "./providers";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import type { ReactNode } from "react";
export const metadata = {
  title: "QUANTARA",
  description: "Planning & optimization platform.",
  icons: { icon: [{ url: "/favicon.ico" }, { url: "/favicon.png", type: "image/png" }], apple: "/apple-touch-icon.png" },
};
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F6F5F1" }, { media: "(prefers-color-scheme: dark)", color: "#111317" }] };
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="ar" dir="rtl" suppressHydrationWarning><head><title>QUANTARA</title><script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} /></head><body><Providers>{children}</Providers></body></html>;
}
