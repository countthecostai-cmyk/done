import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { SiteFooter } from "@/components/SiteFooter";
import { SkipLink } from "@/components/SkipLink";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://done.app";
const title = "Done — Local help, on demand";
const description =
  "Done is a local services marketplace. Book someone nearby, a Doer, for moving help, cleaning, yard work, errands, pet care and more. You only pay once the job is done.";

// One text font everywhere. Bricolage is kept only for the "done." wordmark.
const textFont = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const brandFont = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["800"],
  variable: "--font-bricolage",
  display: "swap",
});

// Light-only design: keep Safari's toolbar and built-in controls light even
// when the phone is in dark mode.
export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  openGraph: {
    title,
    description,
    siteName: "Done",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${brandFont.variable} ${textFont.variable}`}>
      <body className="min-h-screen bg-white text-neutral-900 antialiased">
        <SkipLink />
        <Nav />
        <main id="main-content" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
