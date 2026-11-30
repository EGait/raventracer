<p align="center"><img src="public/ravenmark-lockup-dark.svg" alt="Ravenmark Security" width="420"></p>

# Ravenmark Security

A Solana stolen-funds tracer and drainer watchlist for NFT communities and small projects without a security team. Paste a drained wallet. Ravenmark traces where the funds went, labels the endpoints, and produces a public incident report you can post in Discord. Confirmed drainer wallets go on a shared watchlist that alerts other communities.

Ravens remember faces and hold grudges. Ravenmark never forgets a drainer wallet.

Live: https://ravenmark.vercel.app (custom domain ravenmarksecurity.com coming) · Spec: [SPEC.md](SPEC.md)

## Stack

Next.js (App Router) + TypeScript + Tailwind · Supabase (Postgres) · Helius · Discord webhooks · Vercel

## Local setup

```bash
npm install
cp .env.example .env.local   # fill in values, never commit them
npm run dev
```

Apply the schema by running `supabase/migrations/0001_init.sql` in the Supabase SQL editor (or `supabase db push` with the CLI).

| Variable | Used for |
|---|---|
| `HELIUS_API_KEY` | Enhanced Transactions API and webhook registration |
| `HELIUS_WEBHOOK_SECRET` | Verifying `/api/helius-webhook` calls |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public reads |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side writes only |
| `ADMIN_PASSWORD` | `/admin` |

## Checks

```bash
npm run typecheck && npm run lint && npm run build
```

CI runs the same three on every push to `main` and every PR.

## Shared tables

`labels` and `watchlist` are read by other apps, so their shape is a contract.

- **labels**: `address`, `label_type` (`exchange | bridge | mixer | drainer | phishing | protocol`), `name`, `reason_code`, `source_url` (required), `created_at`. Hand-curated. No row without a source.
- **watchlist**: `address`, `status` (`pending | approved | rejected`), `reason_codes[]`, `evidence_urls[]`, `notes`, `submitted_by`, `created_at`, `approved_at`. Only `approved` rows are public.

### Loading labels

- `supabase/seed/labels.csv`: hand-curated rows. Every row needs an https `source_url`. Never invent addresses.
- `supabase/seed/labels-okx.csv`: generated from OKX's published wallet list. Each Solana address signed "I am an OKX address" and the ed25519 signature is verified before it's included. To refresh it, download the newest `por_csv_*.zip` linked from https://www.okx.com/en-us/proof-of-reserves/download, unzip it under `data/okx/` (gitignored), then run:
  `node scripts/import-okx-labels.mts data/okx/extracted/<file>.csv <zip url>`
- `npm run labels:check` validates every `labels*.csv`; `npm run labels:seed` loads them into Supabase (hand-curated `labels.csv` wins on conflicts).

Reason codes: `DR01` funds direct from a confirmed victim · `DR02` within 2 hops of a confirmed drainer · `DR03` community report with evidence · `DR04` phishing contract or signature pattern · `EX01` exchange · `BR01` bridge · `MX01` mixer.

---

Ravenmark Security is an independent tool. We never ask for seed phrases or private keys, and we never charge to recover funds.
