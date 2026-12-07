import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import { Toaster } from "@/components/ui/toaster";
import { EnvBanner } from "@/components/layout/env-banner";
import "./globals.css";

// NFR-4.2: Poppins is the only font.
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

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
    <html lang="en" className={poppins.variable}>
      <body>
        <EnvBanner />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
