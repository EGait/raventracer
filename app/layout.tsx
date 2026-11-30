import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { Logo } from "@/components/Logo";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const description =
  "Trace stolen funds from a drained Solana wallet, label where they went, and share an incident report with your community.";

export const metadata: Metadata = {
  metadataBase: new URL("https://ravenmarksecurity.com"),
  title: { default: "Ravenmark Security", template: "%s · Ravenmark Security" },
  description,
  openGraph: { siteName: "Ravenmark Security", title: "Ravenmark Security", description, type: "website" },
  twitter: { card: "summary_large_image", title: "Ravenmark Security", description },
};

const nav = [
  { href: "/watchlist", label: "Watchlist" },
  { href: "/communities", label: "Communities" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="border-b border-border">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
            <Link href="/" aria-label="Ravenmark Security home">
              <Logo />
            </Link>
            <nav className="flex gap-5 text-sm text-muted">
              {nav.map((n) => (
                <Link key={n.href} href={n.href} className="hover:text-foreground">
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>

        <main className="flex-1">{children}</main>

        <footer className="border-t border-border">
          <div className="mx-auto max-w-5xl px-4 py-6 text-sm text-muted">
            Ravenmark Security is an independent tool. We never ask for seed phrases or private keys, and we never
            charge to recover funds.
          </div>
        </footer>
      </body>
    </html>
  );
}
