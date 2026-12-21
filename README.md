<p align="center"><img src="public/raventracer-lockup-dark.svg" alt="Raven Tracer" width="420"></p>

# Raven Tracer

See where your Solana money goes. Paste any wallet address or .sol name and Raven Tracer shows what it's worth, what you spent the most on, who you paid, and which of your tokens are junk you can't actually sell. In plain English, no spreadsheets, and you can download any result as a PDF or CSV.

If money left that you didn't send, the same site traces where the stolen funds went and which exchange they reached, so you know who to report it to.

Ravens remember faces. Raven Tracer remembers where every coin went.

**Every dollar figure on the site comes from the CoinGecko API:** live and historical prices, onchain (GeckoTerminal) prices and pool liquidity for long-tail Solana tokens, and token trust data. 8 endpoints, listed in [Powered by the CoinGecko API](#powered-by-the-coingecko-api).

Live: https://raventracer.com · Android app: live on the Solana Seeker dApp Store · Demo video: https://youtu.be/IEfU8_J396Q · Spec: [SPEC.md](SPEC.md)

**Try it without a wallet of your own:** click an example on the home page and it types the address into the form and runs it for you, or open them directly:

- [A spending page](https://raventracer.com/money/8WRCJ3FnU2yrxDVhJ8T6a2UpDfCpUXwa6xUaXgDo2YfA?days=30): what the wallet is worth and where its money went, priced by CoinGecko.
- [A trace on Solana](https://raventracer.com/trace/J3UHdzqU8q38SjDtFcprcrt9d8Fv8w2NxMbxkc8AAYLG?since=1777334400): funds followed four hops, valued with CoinGecko price history.
- [A trace across a bridge](https://raventracer.com/trace/9dpS81HNtoVnQFQPwZwKTbC5FgSSGofujaqVMSMPjQGg?since=1796989571): 520 USDC sent through Allbridge to Ethereum, then followed two hops to a wallet tagged "Poloniex: Hot Wallet".

Both forms also take `.sol` names.

| Where your money went | Tracing funds out of a wallet |
|---|---|
| <img src="docs/screenshots/money.png" alt="Spending page: what the wallet is worth, what it spent by category, a day-by-day chart, and tokens bought" width="420"> | <img src="docs/screenshots/trace-summary.png" alt="Trace page: wallets reached, the exchange the funds reached, and the value sent out priced with CoinGecko" width="420"> |
| **Flow graph:** click a wallet to see how the money reached it | **Token checks** with CoinGecko trust data |
| <img src="docs/screenshots/trace-graph.png" alt="Flow graph with one wallet selected and its path highlighted" width="420"> | <img src="docs/screenshots/trace-token-checks.png" alt="Token checks: CoinGecko trust score, verified status and category, issuer powers, RugCheck warnings" width="420"> |

**Across a bridge:** Solana → Allbridge → Ethereum → an exchange hot wallet

<img src="docs/screenshots/trace-bridge.png" alt="Flow graph: the starting wallet sends 520 USDC through Allbridge to Ethereum, where it moves two hops to a wallet tagged Poloniex: Hot Wallet" width="860">

The wallets in these screenshots are ordinary public Solana wallets picked for demonstration, not known victims or suspects. "Starting wallet" is simply where a trace begins.

## Powered by the CoinGecko API

CoinGecko is the data layer behind every number a user sees. Without it, Raven Tracer would show raw token amounts with no idea what they're worth.

| What the user sees (example wallet) | CoinGecko data behind it |
|---|---|
| **"Your wallet is worth $5,558"** | Live USD prices for SOL and every token, including long-tail tokens with no coin listing (onchain token data) |
| **"Junk tokens you can't sell"** | Pool liquidity per token: under $5,000 of liquidity means it can't realistically be sold, so it's left out of the total |
| **"You spent $41K: 87% on NFTs"** | Hourly SOL price history, so every past payment is valued at the price on the day it happened |
| **"ZEC: $4,700 in, down $3,434"** | Today's prices against what was paid and what came back from selling |
| **"$1,595 sent out, worth $840 today"** (tracer) | Historical token prices at the hour of each transfer, from coin price history or the token's top pool's hourly candles |
| **Token checks** (tracer) | Token info: trust score, verified status, category, holder count, top-10 share, honeypot flag |
| **"$520 sent out"** through a bridge (tracer) | Funds that left through a bridge are priced like any other transfer, at the hour they left, so the loss estimate covers money that went to another chain |

**8 CoinGecko endpoints, 5 of them onchain (GeckoTerminal) data.** Full list and details in [How the CoinGecko API is used](#how-the-coingecko-api-is-used). Attribution ("Data provided by CoinGecko") appears on every page that shows prices.

## Hackathon entry: "Where's my money" (built from 1 Dec 2026)

Raven Tracer started on 30 Nov 2026 as a stolen-funds tracer. Everything below was built from 1 Dec 2026 for the CoinGecko "Long Tail: Consumer Apps with CoinGecko Data" track:

- **`/money/[wallet]`**: a spending and holdings page for any Solana wallet, over the last 7, 30 or 90 days.
  - **What it's worth.** Every SOL and token balance, valued in USD with CoinGecko prices and 24h change.
  - **Junk tokens called out.** Tokens whose pools hold under $5,000 of liquidity can't realistically be sold, so they're flagged and left out of the total instead of inflating it. Airdropped spam lands here.
  - **Where the money went.** Every outgoing transaction is valued at the SOL price at the hour it happened and sorted into plain buckets: buying tokens, NFTs, exchanges, staking & DeFi, apps, network fees, and wallets we don't recognize. For token buys it shows what you bought, and whether you still hold it or sold it.
  - **Who you paid, your biggest payments, and a day-by-day chart.**
  - **No wallet needed.** You paste an address; Raven Tracer never connects to a wallet or asks you to sign anything.
- **Tracer additions, built 7 Dec 2026.** The tracer's core (follow transfers hop by hop, stop at exchanges) predates 1 Dec; these parts are new:
  - **Estimated value sent out.** Every transfer out of the traced wallet is priced at the hour it happened, using CoinGecko's price history, or the token's top-pool hourly candles for tokens CoinGecko doesn't list. Today's value of the same tokens comes from CoinGecko's current onchain prices.
  - **Token checks.** For each token that moved: CoinGecko's token info (trust score, verified status, category such as "Tokenized Stocks", holder count, top-10 share, honeypot check), plus what the issuer can still do, read from the chain (mint more, freeze, take tokens, pause, transfer hooks and fees), plus RugCheck's danger-level warnings. Shown as warning signs, not verdicts.
  - **Known program list.** 116 Solana programs (DEXes, launchpads, bridges, system programs), each with a source and checked as executable onchain, so a trace names them instead of chasing them as suspects.
  - **"Likely deposit address" hint.** An unknown wallet that passed everything on to one exchange is flagged as that exchange's likely deposit address: the address to put in a freeze request.
  - **New flow graph.** Shown first on the trace page. Readable at any size, centred, with a full-screen mode (and mini-map there); click a wallet to highlight how the money reached it; lines are coloured only where money reached an exchange, bridge or flagged wallet; page scrolling doesn't get trapped by the graph.
- **`.sol` names.** Both tools accept a Solana Name Service name (e.g. `toly.sol`) as well as an address.
- **Example wallets** on the home page, a light theme by default (dark is one click away), and a phone-friendly header.
- The home page now leads with spending; the tracer is the second tool.
- The site was renamed from "Ravenmark Security" to "Raven Tracer" to cover both tools.

Code: `lib/coingecko.ts`, `lib/money/*`, `components/money/*`, `app/api/money/route.ts`, `app/money/[wallet]/page.tsx`; for the tracer additions, `lib/prices.ts`, `lib/tokenRisk.ts`, `lib/programs.ts`, `lib/trace/programs.json`, `lib/trace/rules.ts`, `app/api/trace/tokens/route.ts`, `components/trace/*`.

### Since submission (8–15 Dec 2026)

The entry was submitted on 7 Dec. These changes came after it:

- **Download PDF and CSV.** Spending and Trace results each have a "Download PDF" button (a clean, printable report you save as a PDF, ready to send to an exchange) and a "Download CSV" button (every row, for a spreadsheet). Both are built in the browser; nothing extra is sent to a server. Code: `lib/export/*`, `components/DownloadButtons.tsx`.
- **New home page.** A short intro, then Spending and Trace as two equal cards side by side, with their address boxes lined up and clearly labelled. The header's Spending and Trace links open each tool on its own (`/?tab=money`, `/?tab=trace`).
- **Tidier home cards and examples you can watch (15 Dec).** Both cards share one layout: intro, then the form (on Trace, the address and start date side by side, the button under them, and the seed-phrase warning as one line), then a short list of examples, each with a copy icon. Clicking an example types its address (and date) into the form and presses the button, so a first-time visitor sees how to use it; Ctrl/Cmd-click still opens the result directly. Code: `components/TraceForm.tsx`, `components/MoneyForm.tsx`, `components/ExampleWallet.tsx`, `lib/exampleFill.ts`.
- **No wallet connection at all.** The old "Connect wallet" button was removed; every tool works from a pasted address or `.sol` name.
- **Privacy policy and terms** (`/privacy`, `/terms`), plus a footer with CoinGecko attribution.
- **About page** at [/about](https://raventracer.com/about) (14 Dec): what Raven Tracer does and never does, where its data comes from, and how to get in touch.
- **Privacy-safe visit counts and security headers (15 Dec).** Optional Google Analytics (on only when `NEXT_PUBLIC_GA_ID` is set) that never sees a wallet address: every hit is checked in the browser before it's sent, and wallet pages are counted as `/trace/[wallet]` and `/money/[wallet]`. The privacy policy lists every cookie. Every page is also served with standard security headers (no framing, no MIME sniffing, origin-only referrers). Code: `components/Analytics.tsx`, `next.config.ts`.
- **Feature events (21 Dec).** With analytics on, a few named events show how the tools are used: `trace_start`, `trace_complete` (counts and seconds only), `trace_failed`, `spending_start`, `spending_period`, `lookup_error`, `example_click` and `report_download`. Parameters are fixed labels and counts, never an address, a .sol name or typed text. Code: `lib/analytics.ts`.
- **Faster examples and correct totals (15 Dec).** The example traces on the home page open in about a second: a finished, complete trace of an example wallet is kept for a week (incomplete ones are never kept). The trace summary's transfers, wallets and endpoints now count both chains, so a trace that crosses a bridge shows the Ethereum hops in its totals too. Code: `app/api/trace/route.ts`, `components/trace/labels.ts`.
- **Cross-chain: where bridged funds landed.** When funds leave Solana through a bridge (Wormhole, deBridge, Mayan, Circle CCTP, Allbridge), the trace now shows which chain, address and transaction they arrived at, looked up from the bridge's own records. Funds that arrived on **Ethereum** are followed further there, up to 3 hops, to an exchange where possible. See [Bridges and cross-chain](#bridges-and-cross-chain).
- **Personal report preview** at [/report](https://raventracer.com/report): a "coming soon" page describing the paid report (see [Coming next](#coming-next)). It takes no payments and collects no data.

## How the CoinGecko API is used

All calls are server-side (`lib/coingecko.ts`); the key never reaches the browser. Responses are cached, and rate-limited calls retry with backoff.

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/tokens/multi/{addresses}` | Name, symbol, logo, USD price and total pool liquidity (`total_reserve_in_usd`) for a batch of token mints per call (30 on a Demo key, 50 on a paid key). Liquidity is what separates real holdings from unsellable spam. |
| `/onchain/simple/networks/solana/token_price/{addresses}` | 24h price change for each held token. |
| `/simple/price?ids=solana` | Current SOL price and 24h change. |
| `/coins/solana/market_chart` | Hourly SOL/USD history, so a payment made last Tuesday is valued at last Tuesday's price, not today's. |
| `/coins/solana/contract/{mint}/market_chart/range` | Tracer: a stolen token's USD price at the hour it left the victim's wallet (listed coins). |
| `/onchain/networks/solana/tokens/{mint}/pools` + `/onchain/networks/solana/pools/{pool}/ohlcv/hour` | Tracer: the same historical price for long-tail tokens with no coin listing, from their top pool's hourly candles. |
| `/onchain/simple/networks/solana/token_price/{addresses}` | Tracer: today's value of what was taken. |
| `/onchain/networks/solana/tokens/{mint}/info` | Tracer: token trust data for every token that moved (GeckoTerminal trust score, verified, categories, holder count and top-10 share, honeypot flag). |

The onchain endpoints cover long-tail Solana tokens that have no CoinGecko listing yet, which is most of what a typical wallet holds. A token CoinGecko doesn't know is shown as "no price data" rather than guessed at. Every money page carries a "Data provided by CoinGecko" attribution linking to the API, and the trace page credits CoinGecko under its prices and its token trust data. Historical prices are cached for good (the past doesn't change), so repeat traces cost no extra calls.

Other sources are used only alongside CoinGecko: Jupiter's free price API fills in a current price when CoinGecko has none, and RugCheck's public API adds rug-pull warnings.

## How Solana is used

Wallet data comes straight from Solana mainnet through Helius (`lib/helius.ts`):

- **Balances:** the DAS `getAssetsByOwner` RPC method returns the SOL balance, every fungible token, and an NFT count.
- **History:** the Enhanced Transactions API returns parsed transactions (up to 800 for the money page) with token transfers, native transfers, fees, and the program that handled each one (Jupiter, Raydium, Magic Eden, Marinade and so on). Raven Tracer uses that `source` field and the net balance change per transaction to decide each bucket.
- **Exchanges:** recipients are checked against a table of exchange addresses, each with a published source (see [Labels](#labels)).
- **Token mints:** `getMultipleAccounts` reads each traced token's mint and freeze authority and its Token-2022 extensions, and DAS `getAssetBatch` gives names and symbols.
- **Programs:** every ID in `lib/trace/programs.json` is checked to be an executable program on mainnet (`npm run programs:check`).
- **Bridges:** each parsed transaction's instructions (including inner, CPI instructions) are checked against the known bridge programs, so a deposit into a bridge vault is recognised as funds leaving Solana (see [Bridges and cross-chain](#bridges-and-cross-chain)).
- **`.sol` names:** resolved to the owning wallet through the Solana Name Service's public SDK proxy (`lib/sns.ts`), cached for an hour.

## Tracing stolen funds

Paste a drained wallet at `/trace/[wallet]`. Raven Tracer follows outgoing funds up to four hops, stops at exchanges, mixers and known programs, and lists every endpoint with the transaction signatures, so a victim can report deposit addresses to the exchange while there's still time to freeze them. When funds go into a bridge, it looks up where they landed on the other chain. NFT marketplace activity is ignored so trades don't look like theft.

After the trace, the page prices what left the wallet (then and now) and checks every token that moved. That runs as a second request (`POST /api/trace/tokens`), so a slow price source never holds up the trace itself.

Planned, not built yet: saved public incident reports, and a shared drainer watchlist with admin review (see SPEC.md).

## Bridges and cross-chain

Thieves often move funds off Solana through a bridge. Bridge deposits land in vaults and program-owned accounts, not at the bridge's address, so Raven Tracer spots them by **program**: a transaction that calls a known bridge program (directly or as an inner instruction) and costs the traced wallet funds is a **bridge exit**. The vault isn't followed as if it were a wallet. Transactions where the wallet only *receives* bridged funds aren't exits.

For each exit, Raven Tracer asks the bridge where the funds went. All of these APIs are free and need no key:

| Bridge | Solana programs (in `lib/trace/programs.json`) | Looked up with |
|---|---|---|
| Wormhole | Core, Token Bridge | Wormholescan operations API |
| deBridge | DLN source and destination | deBridge DLN order API |
| Mayan | Swift, Swift v2, MCTP, Fast MCTP, Wormhole Swap, Blink | Mayan Explorer API |
| Circle CCTP | V1 and V2 MessageTransmitter and TokenMessengerMinter | Circle Iris API v2 (Solana is CCTP domain 5) |
| Allbridge Core | CCTP route, LI.FI Intents route | LI.FI (Allbridge has no public status API) |

Every bridge a transaction calls is asked in turn, most specific first (Mayan and Allbridge run on top of CCTP and Wormhole), then LI.FI's status API as a fallback for anything else. Each program ID comes from the bridge's official docs, with the link in its `source` field.

What the trace shows:

- **Flow graph:** a node for each destination (chain badge, address) joined by a dashed line named after the bridge. Click it for the details and explorer links.
- **"Where the funds ended up"**, the timeline and the PDF/CSV downloads: one row per bridge exit with the destination chain, address, amount, status and which API answered ("via Circle Iris").
- **Wording:** "Arrived on Base" only when a bridge API returned the destination transaction. Otherwise "Bridged out, destination not confirmed yet", or "The bridge reports this transfer was refunded". Never a verdict.
- The loss estimate counts funds the starting wallet sent straight into a bridge, priced with **CoinGecko** at the hour they left, the same as any other transfer (in the example, 520 USDC sent out is valued at $520).

Limits: funds are followed further only on Ethereum (below); for other chains the destination address is where to look next, in that chain's explorer. Bridge lookups run alongside the trace (3 at a time, up to 8 seconds each, inside the trace's time limit); one that doesn't answer in time shows as "not confirmed yet", and a bridge API failing never fails the trace. Final answers are cached for 7 days, pending ones for 60 seconds. Bridges not in the table (Across, Relay and others) aren't detected yet.

Check one transaction by hand, using the same code as the trace:

```bash
npm run bridge:check -- <solana signature> [sending wallet]
```

Code: `lib/bridges/*` (detection, one resolver per bridge, chain IDs), `lib/trace/engine.ts`, `components/trace/FlowGraph.tsx`, `scripts/check-bridge.mts`.

### Following funds on Ethereum

When a bridge confirms the funds arrived on Ethereum, the trace page follows them from there (`POST /api/trace/evm`, run after the Solana trace so it never slows it down):

- **Only the token that arrived.** The bridge's destination transaction receipt says exactly which token (or ETH) was delivered and in which block; only that token is followed from then on. Scammers send look-alike tokens ("USḎC") from look-alike addresses to poison wallet histories; those never match and are never followed.
- **Up to 3 hops and 20 addresses**, stopping at exchanges, smart contracts (DEXes, apps, other bridges) and busy addresses. ETH under 0.001 isn't followed.
- **Exchange names** come from Blockscout's public name tags (its metadata service). An address tagged as an exchange hot wallet or deposit address stops the trace and is called out as the place to report; DEX routers, which are also tagged "exchange", are treated as apps. Shown as "(Blockscout tag)", not as a verdict.
- **History** comes from Etherscan when a free `ETHERSCAN_API_KEY` is set (its limit is per key, so it isn't shared with other sites on the same server), with Routescan's free, keyless Etherscan-compatible API as the fallback, or as the only source without a key. Whether an address is a contract is read from the chain (`eth_getCode` on a public RPC).
- Shown in the flow graph (the columns continue from the Ethereum destination node, exchanges in green), in a "Followed on Ethereum" section (each transfer with Etherscan links, and where each branch ended) and in the PDF and CSV.

Not covered yet: other EVM chains (Base, Arbitrum and the rest need a free API key from a provider that covers them), swaps inside Ethereum (a DEX is treated as an end point), and funds bridged from Ethereum back to Solana. Base is not followed on purpose for now.

Check one address by hand:

```bash
npm run evm:check -- <0x address> [destination tx hash] [unix time]
```

Code: `lib/evm/*`, `app/api/trace/evm/route.ts`, `components/trace/EvmSection.tsx`, `scripts/check-evm.mts`.

## Labels

Labels are the weakest part of any on-chain tool, so Raven Tracer is strict about them: **no label without a public source, and no invented addresses.** A wallet we can't identify is shown as unrecognized, never guessed.

What's loaded today:

- **OKX: 16,050 addresses**, from OKX's own proof-of-reserves file. Each Solana address signed "I am an OKX address" and Raven Tracer verifies every ed25519 signature before importing it.
- **Known programs: 128**, in `lib/trace/programs.json`: Jupiter's published program-to-name list (fetched 7 Dec 2026), Solana's system programs, Jupiter V6, and the bridge programs of Wormhole, deBridge, Mayan, Circle CCTP and Allbridge Core, each with its source.
- **Patterns, not labels:** "likely deposit address" is Raven Tracer's own guess from the transfers, shown as "looks like", with the transactions behind it.
- Hand-curated `labels.csv`: empty for now.

Known gap: most exchanges don't publish their Solana wallets, and every customer gets a unique deposit address that no public list covers. So money sent to Coinbase, Binance and others usually shows up as "wallets we don't recognize", and the UI says so.

### Loading labels

- `supabase/seed/labels.csv`: hand-curated rows. Every row needs an https `source_url`. Never invent addresses.
- `supabase/seed/labels-okx.csv`: generated from OKX's published wallet list. To refresh it, download the newest `por_csv_*.zip` linked from https://www.okx.com/en-us/proof-of-reserves/download, unzip it under `data/okx/` (gitignored), then run:
  `node scripts/import-okx-labels.mts data/okx/extracted/<file>.csv <zip url>`
- `npm run labels:check` validates every `labels*.csv`; `npm run labels:seed` loads them into Supabase (hand-curated `labels.csv` wins on conflicts).

Reason codes: `DR01` funds direct from a confirmed victim · `DR02` within 2 hops of a confirmed drainer · `DR03` community report with evidence · `DR04` phishing contract or signature pattern · `EX01` exchange · `BR01` bridge · `MX01` mixer.

## Coming next

- **Ask for a human review.** A free request form at the end of a trace, for when the automatic trace isn't enough. It will never ask for a fee, a seed phrase or a wallet signature.
- **Personal scam report (paid).** A written report on a drained wallet: where the funds went, linked wallets, known scam labels and who to report it to. Paid in USDC on Solana (wallet or Solana Pay QR); the only thing you sign is the payment. Information only: it never promises to recover funds. The free trace stays free. Preview page: [/report](https://raventracer.com/report).
- **More exchange labels.** Exchange main wallets learned from their known deposit addresses, so deposit addresses that aren't in any published list can still be recognised.
- **Follow funds on more chains.** Ethereum is done; next are Base, Arbitrum and other EVM chains, more bridges (Across, Relay), following swaps on Ethereum, and funds bridged back to Solana.
- **Fresh-wallet check.** Flag wallets created minutes before they received stolen funds, and wallets that share a funder.

## Contact

- Email: [raventracer.app@gmail.com](mailto:raventracer.app@gmail.com)
- X: [@RavenTracerApp](https://x.com/RavenTracerApp)
- Bugs and ideas: [GitHub issues](https://github.com/EGait/raventracer/issues)

## Stack

Next.js (App Router) + TypeScript + Tailwind · CoinGecko API (prices, onchain data, token trust) · Helius (Solana) · bridge APIs (Wormholescan, deBridge, Mayan, Circle, LI.FI) · Etherscan / Routescan and Blockscout (Ethereum) · Supabase (Postgres) · Vercel

## Local setup

```bash
npm install
cp .env.example .env.local   # fill in values, never commit them
npm run dev
```

Apply the schema by running `supabase/migrations/0001_init.sql` in the Supabase SQL editor (or `supabase db push` with the CLI).

| Variable | Used for |
|---|---|
| `HELIUS_API_KEY` | Balances, transaction history, webhook registration |
| `HELIUS_WEBHOOK_SECRET` | Verifying `/api/helius-webhook` calls |
| `COINGECKO_API_KEY` | Prices and token data. Demo and paid keys both work; the plan is detected automatically. |
| `COINGECKO_PLAN` | Optional. `pro` or `demo` to skip auto-detection. |
| `JUPITER_API_KEY` | Optional. A free Jupiter key raises the fallback price API's rate limit; it works without one. |
| `LIFI_API_KEY` | Optional. Raises the rate limit of LI.FI's status API, the fallback for bridge lookups; it works without one. |
| `ETHERSCAN_API_KEY` | Optional. A free Etherscan key, used first for Ethereum history after a bridge; without it, Routescan (keyless) is used. |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public reads |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side writes and the response cache |
| `ADMIN_PASSWORD` | `/admin` (planned) |
| `NEXT_PUBLIC_GA_ID` | Optional. A Google Analytics 4 ID (`G-...`); leave empty to turn analytics off. Wallet addresses are never sent. |

Without a CoinGecko key the money page still loads, but shows "Prices are unavailable".

## Checks

```bash
npm run typecheck && npm run lint && npm run build
```

CI runs the same three on every push to `main` and every PR. With a `HELIUS_API_KEY` in `.env.local`:

- `npm run programs:check`: every known program ID is unique, has a source, and is an executable program on mainnet.
- `npm run bridge:check -- <signature>`: runs bridge detection and the lookups on one transaction.
- `npm run evm:check -- <0x address> [destination tx]`: follows funds on Ethereum from one address (no key needed).

## Shared tables

`labels` and `watchlist` are read by other apps, so their shape is a contract.

- **labels**: `address`, `label_type` (`exchange | bridge | mixer | drainer | phishing | protocol`), `name`, `reason_code`, `source_url` (required), `created_at`.
- **watchlist**: `address`, `status` (`pending | approved | rejected`), `reason_codes[]`, `evidence_urls[]`, `notes`, `submitted_by`, `created_at`, `approved_at`. Only `approved` rows are public.

---

Raven Tracer is an independent tool that only reads public blockchain data. We never ask for seed phrases or private keys, and we never charge to recover funds.
