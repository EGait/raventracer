# Raven Tracer: Spec v1 (written as "Ravenmark Security")

Domain: raventracer.com (bought 2026-12-14; was planned as ravenmarksecurity.com)

Name story: ravens remember faces and hold grudges against people who wrong them. Raven Tracer never forgets a drainer wallet.

## What it is

A Solana stolen funds tracer and drainer watchlist for NFT communities and small projects without a security team. A community mod pastes in a drained wallet. The app traces where the funds went, labels the endpoints (exchange, bridge, mixer, known drainer), and produces a public incident report the mod can post in Discord. Confirmed drainer wallets go on a shared watchlist that alerts other communities.

Built for Solana's Requests for Startups #4 (Security in the AI era).

## Stack

Same flow as SolanaFeed, arccrcl and rhoodchain.

- Next.js (App Router) + TypeScript + Tailwind
- Supabase (Postgres) for data
- Helius for transaction history and webhooks
- Discord webhooks for alerts (no bot in v1)
- GitHub repo: EGait/raventracer (renamed from ravenmark on 2026-12-07)
- Custom domain: raventracer.com (www redirects to it), connected in Vercel; raventracer.vercel.app still works
- Vercel deploy from main, with preview deploys on PRs
- GitHub Actions CI: typecheck, lint, build

## Environment variables

```
HELIUS_API_KEY=
HELIUS_WEBHOOK_SECRET=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ADMIN_PASSWORD=
```

Add `.env.example` with these keys. Never commit real values.

## Pages

| Route | Purpose |
|---|---|
| `/` | Landing. One input: paste a victim wallet. Short explainer of what the tool does. |
| `/trace/[wallet]` | Runs the trace and shows results. Button to save as a report. |
| `/report/[id]` | Public, shareable incident report. Clean enough to screenshot into Discord. |
| `/watchlist` | Public list of flagged wallets with reason codes and evidence links. |
| `/communities` | Community signup: name, wallets to watch, Discord webhook URL. |
| `/admin` | Password-protected. Review submitted flags, approve or reject, edit labels. |

## Core feature 1: Trace

Input: victim wallet address, optional start time (defaults to last 7 days).

Steps:
1. Pull the victim's recent transactions from the Helius Enhanced Transactions API (parsed history by address).
2. Find outflows: SOL transfers, SPL token transfers (USDC, USDT, other tokens), and NFT transfers out of the victim wallet.
3. For each receiving wallet, follow its outflows. Repeat up to 4 hops (make this a config value).
4. Stop following a branch when it hits a labeled endpoint (exchange, bridge, mixer) or when the amount drops below a dust threshold (config value).
5. Cap total wallets visited per trace (start at 200) to protect the API budget.
6. Cache Helius responses in Supabase for 10 minutes so repeat traces are cheap.

Output:
- A flow graph: nodes are wallets, edges are transfers with amount, token, and timestamp
- A timeline of every transfer in order
- An endpoints summary: where funds ended up, with labels and amounts
- For any exchange endpoint, a "next steps" box saying to report the deposit address to that exchange's support or security team

Use a simple graph library (React Flow or similar). Show truncated addresses with copy buttons and Solscan links.

## Core feature 2: Labels and reason codes

Every flagged wallet gets a reason code so a mod can see why it was flagged and defend it. Modeled on fraud vendor reason codes.

| Code | Meaning |
|---|---|
| `DR01` | Received funds directly from a confirmed victim |
| `DR02` | Linked to a confirmed drainer within 2 hops |
| `DR03` | Reported by a community with evidence |
| `DR04` | Interacted with a known phishing site contract or signature pattern |
| `EX01` | Known exchange deposit or hot wallet |
| `BR01` | Bridge contract or bridge deposit |
| `MX01` | Mixer or privacy protocol |

`labels` starts as a seed table that E fills in by hand. **Do not invent addresses.** Every seed row needs a `source_url` showing where the label came from. If a label has no source, leave it out.

## Core feature 3: Watchlist

- Anyone can submit a wallet with a reason code and evidence links. Submissions start as `pending`.
- Admin approves or rejects. Only `approved` wallets show on the public watchlist and trigger alerts.
- Each watchlist entry shows its reason codes, evidence, the date added, and linked reports.
- Include a "dispute this flag" link that opens a simple form. False positives must have a way out.

## Core feature 4: Alerts

- A community registers its wallets (treasury, mint authority, mod wallets, or members who opt in) and a Discord webhook URL.
- Register those wallets with a Helius webhook pointing to `/api/helius-webhook`.
- On each event, verify the webhook secret. Then check whether the counterparty is on the approved watchlist.
- On a match, post to the community's Discord webhook: which wallet, what happened, the reason code, and a link to run a trace.

## Data model (Supabase)

```
labels        (address pk, label_type, name, reason_code, source_url, created_at)
watchlist     (address pk, status [pending|approved|rejected], reason_codes text[],
               evidence_urls text[], notes, submitted_by, created_at, approved_at)
reports       (id uuid pk, victim_address, trace_json jsonb, summary, created_at,
               community_id fk null)
communities   (id uuid pk, name, discord_webhook_url, created_at)
watched_wallets (id pk, community_id fk, address, created_at)
disputes      (id pk, address, message, contact, status, created_at)
helius_cache  (key pk, response jsonb, fetched_at)
```

Turn on row level security. Public reads only for `labels`, approved `watchlist` rows, and `reports`. All writes go through server routes using the service role key. Never expose Discord webhook URLs to the client.

## Report page rules

- Show wallet addresses and onchain facts only. No real names, socials, or personal info about anyone, even suspected scammers.
- Wording: "flagged" and "linked to", never "is a criminal."
- Footer: "Onchain analysis, not legal proof. Dispute a flag here."
- Site-wide footer: "Raven Tracer is an independent tool. We never ask for seed phrases or private keys, and we never charge to recover funds." Recovery scammers target victims, so this line has to be on every page.
- Add Open Graph tags so the link previews nicely in Discord and X.

## Build order

1. **Setup:** scaffold the Next.js app, Supabase project and schema, GitHub repo, Vercel deploy, CI workflow, and `.env.example`.
2. **Trace engine:** Helius client, hop logic, caching, and the trace page with the graph and timeline.
3. **Reports:** save a trace as a report and build the public report page with OG tags.
4. **Labels and watchlist:** seed table, submission form, admin review, and disputes.
5. **Alerts:** community signup, the Helius webhook endpoint, and Discord posting.
6. **Polish:** landing page copy, README with screenshots, and a demo report from a real past incident.

Finish each step with a working deploy before starting the next.

## Out of scope for v1

AI summaries, user accounts, pricing, cross-chain tracing, a Discord bot with slash commands, and a public API. Revisit after 2 or 3 communities are using it.

## Link to the #10 build

The startup discovery app will read the same approved watchlist to flag founder or team wallets linked to drainers. Keep `watchlist` and `labels` clean and documented so a second app can read them later.
