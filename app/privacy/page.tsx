import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { pageMetadata } from "@/lib/seo";

// Matches components/Analytics.tsx: analytics only runs when a measurement ID is set.
const analyticsOn = Boolean(process.env.NEXT_PUBLIC_GA_ID);

export const metadata: Metadata = pageMetadata("/privacy", { title: "Privacy policy" });

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="15 December 2026">
      <p>
        Raven Tracer reads public Solana blockchain data. It has no accounts, never connects to your wallet, and never
        asks you to sign anything. This page explains what happens to what you type in.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Wallet addresses and .sol names you look up.</strong> They go to our server so it can fetch that
          wallet&apos;s public transactions, balances and prices. Wallet addresses are public on the blockchain, but a
          lookup can still say something about you, so only look up wallets you&apos;re comfortable sharing with the
          services below.
        </li>
        <li>
          <strong>Your light/dark theme choice,</strong> saved in your browser&apos;s local storage. It never leaves your
          device.
        </li>
      </ul>
      {analyticsOn ? (
        <p>
          We use Google Analytics to count visits and see which pages and features are used (for example, how many
          traces are run or reports downloaded, and how long traces take). It sets cookies in your browser and
          shares your IP address and browser details with Google. It never sees wallet addresses: on trace and spending
          pages we send only &quot;/trace&quot; or &quot;/money&quot;, never the address, and feature counts never
          include an address, a .sol name or anything you typed. We don&apos;t use ads, and we
          don&apos;t ask for your name, email, seed phrase or private keys. Never type a seed phrase or private key into
          any website.
        </p>
      ) : (
        <p>
          We don&apos;t use cookies, analytics, ads or trackers, and we don&apos;t ask for your name, email, seed phrase or
          private keys. Never type a seed phrase or private key into any website.
        </p>
      )}

      <h2 id="cookies">Cookies and your browser</h2>
      {analyticsOn ? (
        <>
          <p>We don&apos;t use advertising or tracking cookies. Here is everything this site stores in your browser:</p>
          <ul>
            <li>
              <strong>Google Analytics cookies</strong> (<code>_ga</code> and <code>_ga_…</code>, kept up to 2 years):
              a random ID so Google can count returning visitors. They never contain a wallet address.
            </li>
            <li>
              <strong>Your theme</strong> (light or dark), in local storage. It never leaves your device.
            </li>
          </ul>
          <p>
            To block these cookies, clear or block cookies for this site in your browser settings, or install Google&apos;s{" "}
            <a href="https://tools.google.com/dlpage/gaoptout">Analytics opt-out add-on</a>. The site works the same
            either way.
          </p>
        </>
      ) : (
        <p>
          The only thing this site stores in your browser is your light/dark theme choice, in local storage. It sets no
          cookies.
        </p>
      )}

      <h2>Who else sees a lookup</h2>
      <p>To answer a lookup, our server sends the address (or the tokens it holds) to these services:</p>
      <ul>
        <li>
          <a href="https://www.helius.dev/privacy-policy">Helius</a>: transactions, balances and token details.
        </li>
        <li>
          <a href="https://www.coingecko.com/en/privacy">CoinGecko</a>: token prices and token info.
        </li>
        <li>
          <a href="https://rugcheck.xyz">RugCheck</a> and <a href="https://jup.ag">Jupiter</a>: token risk checks and
          prices.
        </li>
        <li>
          <a href="https://sns.id">Solana Name Service</a>: turning a .sol name into a wallet address.
        </li>
      </ul>
      <p>
        The site is hosted on <a href="https://vercel.com/legal/privacy-policy">Vercel</a>, which keeps standard server
        logs (such as IP address, browser and the page requested). Fetched results are cached in our{" "}
        <a href="https://supabase.com/privacy">Supabase</a> database so repeat lookups are faster and use fewer API calls.
        The cache holds blockchain data and the addresses it belongs to, not anything about you.
      </p>

      <h2>What we never do</h2>
      <ul>
        <li>Sell or share your lookups for advertising.</li>
        <li>Ask you to connect a wallet, sign a message or pay to recover funds.</li>
      </ul>

      <h2>Changes and contact</h2>
      <p>
        If this policy changes, we&apos;ll update this page and the date above. Questions: email{" "}
        <a href="mailto:raventracer.app@gmail.com">raventracer.app@gmail.com</a>, message{" "}
        <a href="https://x.com/RavenTracerApp">@RavenTracerApp</a> on X, or{" "}
        <a href="https://github.com/EGait/raventracer/issues">open an issue on GitHub</a>.
      </p>
    </LegalPage>
  );
}
