import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/toaster";
import { EnvBanner } from "@/components/layout/env-banner";
import "./globals.css";

// NFR-4.2 (font pairing changed at ACL's request): Inter for text, forms and tables;
// Plus Jakarta Sans for headings and key figures; JetBrains Mono for codes.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

// Every page reads the session or settings, so nothing is prerendered at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "ACL Academy Portal", template: "%s · ACL Academy" },
  description: "ACL Academy admin and student portal",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0F3590",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Browser extensions (e.g. translators) add attributes to <html> before React
    // hydrates; this silences only that element's own attribute mismatches.
    <html
      lang="en"
      className={`${inter.variable} ${jakarta.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <body>
        <EnvBanner />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
