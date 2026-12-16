import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata("/terms", { title: "Terms of use" });

export default function Terms() {
  return (
    <LegalPage title="Terms of use" updated="8 December 2026">
      <p>By using Raven Tracer you agree to these terms. If you don&apos;t agree, please don&apos;t use the site.</p>

      <h2>What Raven Tracer is</h2>
      <p>
        A free tool that reads public Solana blockchain data and shows where money went: what a wallet holds, what it
        spent, and where funds that left it ended up. It is for information only. It is not financial, legal or tax
        advice, and it is not a fund-recovery service.
      </p>

      <h2>No guarantees</h2>
      <ul>
        <li>
          Labels (exchange, bridge, mixer, known drainer) come from public sources and can be wrong or out of date. A
          wallet with no label is not safe or innocent; it just isn&apos;t in our list.
        </li>
        <li>
          Prices, loss estimates and token checks are estimates from third-party data and can be wrong, late or missing.
        </li>
        <li>Traces stop at limits (hops, wallets, history) and can miss transfers.</li>
      </ul>
      <p>
        The site is provided &quot;as is&quot;, without warranties of any kind. To the fullest extent the law allows,
        we aren&apos;t liable for losses or decisions based on what it shows. Check anything important with the
        exchange, a lawyer or the police before acting on it.
      </p>

      <h2>Using it fairly</h2>
      <ul>
        <li>Don&apos;t use Raven Tracer to harass, threaten or publicly accuse anyone based only on its output.</li>
        <li>Don&apos;t overload the site or scrape it in bulk.</li>
      </ul>

      <h2>Stay safe</h2>
      <p>
        Raven Tracer never asks for seed phrases or private keys, never asks you to connect or sign with a wallet, and
        never charges to recover funds. Anyone who does, claiming to be us, is a scammer.
      </p>

      <h2>Third-party data</h2>
      <p>
        Price and token data is provided by <a href="https://www.coingecko.com">CoinGecko</a>, and blockchain data by
        Helius, RugCheck, Jupiter and the Solana Name Service, under their own terms.
      </p>

      <h2>Changes and contact</h2>
      <p>
        We may update these terms; the date above shows the latest version. Questions: email{" "}
        <a href="mailto:raventracer.app@gmail.com">raventracer.app@gmail.com</a>, message{" "}
        <a href="https://x.com/RavenTracerApp">@RavenTracerApp</a> on X, or{" "}
        <a href="https://github.com/EGait/raventracer/issues">open an issue on GitHub</a>.
      </p>
    </LegalPage>
  );
}
