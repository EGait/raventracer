import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@/components/Analytics";
import { Logo } from "@/components/Logo";
import { NavTabs } from "@/components/NavTabs";
import { RegisterSW } from "@/components/RegisterSW";
import { ThemeToggle } from "@/components/ThemeToggle";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const description =
  "See where your Solana money goes: what your wallet is worth, what you spend the most on, and where stolen funds ended up.";

// Every Vercel build (production and previews) uses the real domain for link previews; local dev uses localhost.
const siteUrl = process.env.VERCEL ? "https://raventracer.com" : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Raven Tracer: see where your Solana money goes", template: "%s · Raven Tracer" },
  description,
  openGraph: { siteName: "Raven Tracer", title: "Raven Tracer", description, type: "website" },
  twitter: { card: "summary_large_image", title: "Raven Tracer", description, site: "@RavenTracerApp", creator: "@RavenTracerApp" },
  icons: { apple: "/apple-touch-icon.png" },
};

// Runs before paint: saved choice, else system preference, else dark.
const themeScript = `try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark")t="light";document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="light"}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
        <RegisterSW />
        <header className="border-b border-border">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
            <Link href="/" aria-label="Raven Tracer home">
              <Logo />
            </Link>
            <nav className="flex items-center gap-4 text-sm text-muted sm:gap-5">
              <NavTabs />
              <ThemeToggle />
            </nav>
          </div>
        </header>

        <main className="flex-1">{children}</main>

        <footer className="border-t border-border">
          <div className="mx-auto max-w-5xl px-4 py-6 text-sm text-muted">
            <p>
              Raven Tracer is an independent tool. It only reads public blockchain data. We never ask for seed phrases or private keys, and we never
              charge to recover funds.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
              <span>© 2026 Raven Tracer</span>
              <Link href="/report" className="hover:text-foreground">
                Personal report (soon)
              </Link>
              <Link href="/about" className="hover:text-foreground">
                About
              </Link>
              <Link href="/privacy" className="hover:text-foreground">
                Privacy
              </Link>
              <Link href="/terms" className="hover:text-foreground">
                Terms
              </Link>
              <a href="mailto:raventracer.app@gmail.com" className="hover:text-foreground">
                Contact
              </a>
              <a href="https://x.com/RavenTracerApp" className="hover:text-foreground">
                X @RavenTracerApp
              </a>
              <a href="https://github.com/EGait/raventracer" className="hover:text-foreground">
                GitHub
              </a>
              <a href="https://www.coingecko.com" className="hover:text-foreground">
                Price data by CoinGecko
              </a>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
