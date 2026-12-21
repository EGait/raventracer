import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { pageMetadata } from "@/lib/seo";

// Matches components/Analytics.tsx: analytics only runs when a measurement ID is set.
const analyticsOn = Boolean(process.env.NEXT_PUBLIC_GA_ID);

export const metadata: Metadata = pageMetadata("/about", {
  title: "About",
  description:
    "Raven Tracer is a free tool that shows where Solana money goes: what a wallet is worth, what it spends on, and where stolen funds ended up, including across bridges to Ethereum.",
});

export default function About() {
  return (
    <LegalPage title="About Raven Tracer">
      <p>
        Raven Tracer shows where your Solana money goes. Paste any wallet address or .sol name and it tells you what the
        wallet is worth, what it spent the most on, who it paid, and which tokens are junk you can&apos;t actually sell.
        In plain English, no spreadsheets.
      </p>
      <p>
        If money left a wallet that you didn&apos;t send, the same site traces where the stolen funds went, including
        across bridges to Ethereum, and which exchange they reached, so you know who to report it to.
      </p>
      <p>Ravens remember faces. Raven Tracer remembers where every coin went.</p>

      <h2>What it does</h2>
      <ul>
        <li>
          <strong>Where your money went:</strong> balances valued in USD, spending sorted into plain categories, your
          biggest payments and a day-by-day chart.
        </li>
        <li>
          <strong>Junk tokens called out:</strong> tokens with too little liquidity to sell are flagged and left out of
          the total.
        </li>
        <li>
          <strong>Stolen-funds tracing:</strong> follows money hop by hop, prices it at the hour it moved, and flags
          exchanges and bridges along the way.
        </li>
        <li>
          <strong>Downloads:</strong> save any result as a PDF or CSV to share with an exchange, the police or your
          own records.
        </li>
      </ul>

      <h2>What it never does</h2>
      <ul>
        <li>Ask you to connect a wallet, sign anything, or share a seed phrase or private key.</li>
        <li>Charge to recover funds. Anyone who promises to get stolen crypto back for a fee is very likely a scam.</li>
        <li>
          {analyticsOn
            ? "Track your wallets. There are no accounts or ads. Google Analytics counts page visits and feature use but never sees a wallet address."
            : "Track you. There are no accounts, cookies, ads or analytics."}
        </li>
      </ul>

      <h2>Where the data comes from</h2>
      <p>
        Raven Tracer only reads public blockchain data. Prices and token info come from{" "}
        <a href="https://www.coingecko.com">CoinGecko</a>; transactions and balances from{" "}
        <a href="https://www.helius.dev">Helius</a>. The full list is in the{" "}
        <Link href="/privacy">privacy policy</Link>, and the code is open on{" "}
        <a href="https://github.com/EGait/raventracer">GitHub</a>.
      </p>

      <h2>Contact</h2>
      <p>Questions, bug reports or a trace that looks wrong? Get in touch:</p>
      <ul>
        <li>
          Email: <a href="mailto:raventracer.app@gmail.com">raventracer.app@gmail.com</a>
        </li>
        <li>
          X: <a href="https://x.com/RavenTracerApp">@RavenTracerApp</a>
        </li>
        <li>
          GitHub: <a href="https://github.com/EGait/raventracer/issues">open an issue</a>
        </li>
      </ul>
      <p>
        We&apos;ll never message you first asking for money, a wallet connection or your keys. If someone claiming to
        be Raven Tracer does, it isn&apos;t us.
      </p>
    </LegalPage>
  );
}
