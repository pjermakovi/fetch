import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Fetching · Admin",
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Fetching", statusBarStyle: "default" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return <div className="min-h-svh bg-paper font-sans text-ink">{children}</div>;
}
