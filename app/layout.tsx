import type { Metadata, Viewport } from "next";
import { Host_Grotesk } from "next/font/google";
import { Providers } from "@/components/Providers";
import { PwaRegister } from "@/components/PwaRegister";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { FACETS, siteUrl } from "@/lib/brand";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const sans = Host_Grotesk({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${FACETS.name}: ${FACETS.tagline}`, template: `%s | ${FACETS.name}` },
  description: FACETS.description,
  applicationName: FACETS.name,
  manifest: "/manifest.webmanifest",
  openGraph: { siteName: FACETS.name, type: "website" },
  twitter: { card: "summary" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1116" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <Providers>
          <SiteHeader />
          <main id="main" tabIndex={-1} className="flex-1 overflow-x-clip outline-none">
            {children}
          </main>
          <SiteFooter />
        </Providers>
        <PwaRegister />
      </body>
    </html>
  );
}
