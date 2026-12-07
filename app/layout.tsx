import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const description =
  "See where your Solana money goes: what your wallet is worth, what you spend the most on, and where stolen funds ended up.";

// Vercel sets VERCEL_PROJECT_PRODUCTION_URL to the production domain (custom domain once one is added).
const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Raven Tracer: see where your Solana money goes", template: "%s · Raven Tracer" },
  description,
  openGraph: { siteName: "Raven Tracer", title: "Raven Tracer", description, type: "website" },
  twitter: { card: "summary_large_image", title: "Raven Tracer", description },
};

// Runs before paint: saved choice, else system preference, else dark.
const themeScript = `try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark")t="light";document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="light"}`;

const nav = [
  { href: "/#money", label: "Spending", short: "Spending" },
  { href: "/#trace", label: "Trace stolen funds", short: "Trace" },
];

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
        <header className="border-b border-border">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
            <Link href="/" aria-label="Raven Tracer home">
              <Logo />
            </Link>
            <nav className="flex items-center gap-4 text-sm text-muted sm:gap-5">
              {nav.map((n) => (
                <Link key={n.href} href={n.href} className="whitespace-nowrap hover:text-foreground">
                  <span className="sm:hidden">{n.short}</span>
                  <span className="hidden sm:inline">{n.label}</span>
                </Link>
              ))}
              <ThemeToggle />
            </nav>
          </div>
        </header>

        <main className="flex-1">{children}</main>

        <footer className="border-t border-border">
          <div className="mx-auto max-w-5xl px-4 py-6 text-sm text-muted">
            Raven Tracer is an independent tool. It only reads public blockchain data. We never ask for seed phrases or private keys, and we never
            charge to recover funds.
          </div>
        </footer>
      </body>
    </html>
  );
}
