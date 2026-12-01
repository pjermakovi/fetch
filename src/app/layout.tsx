import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";

const sans = Nunito({ variable: "--font-sans-face", subsets: ["latin", "latin-ext"], display: "swap" });

export const metadata: Metadata = { title: "Fetching Dog Grooming" };
export const viewport: Viewport = { themeColor: "#1d1119" };

/** Only the admin and the cancel page use this layout; the public site is served as plain HTML by src/app/route.ts. */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable} style={{ ["--accent" as string]: "#b0306e" }}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
