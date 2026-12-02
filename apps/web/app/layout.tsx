import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "../src/styles.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Mr Trady — Job management for tradies",
  description: "Schedule, quote, invoice and run your trade business.",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/favicon.png", type: "image/png" }], apple: "/icon-192.png" },
  openGraph: { type: "website" },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f97316" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
