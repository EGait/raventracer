-- Ravenmark Security: initial schema
-- Public reads: labels, approved watchlist rows, reports. Everything else is
-- server-only (service role bypasses RLS). All writes go through server routes.
--
-- `labels` and `watchlist` are also read by other apps (startup discovery, #10),
-- so keep their columns stable and documented. See README "Shared tables".

create extension if not exists pgcrypto;

-- Reason codes, shared by labels and watchlist.
--   DR01 received funds directly from a confirmed victim
--   DR02 linked to a confirmed drainer within 2 hops
--   DR03 reported by a community with evidence
--   DR04 interacted with a known phishing contract or signature pattern
--   EX01 known exchange deposit or hot wallet
--   BR01 bridge contract or bridge deposit
--   MX01 mixer or privacy protocol
create or replace function public.is_valid_reason_code(code text)
returns boolean language sql immutable as $$
  select code in ('DR01','DR02','DR03','DR04','EX01','BR01','MX01')
$$;

-- ---------------------------------------------------------------------------
-- labels: hand-curated seed table. Every row must cite a source.
-- ---------------------------------------------------------------------------
create table public.labels (
  address      text primary key,
  label_type   text not null check (label_type in ('exchange','bridge','mixer','drainer','phishing','protocol')),
  name         text not null,
  reason_code  text not null check (public.is_valid_reason_code(reason_code)),
  source_url   text not null check (source_url ~ '^https?://'),
  created_at   timestamptz not null default now()
);
comment on table public.labels is 'Known onchain entities. Every row must have a source_url. Never invent addresses.';

-- ---------------------------------------------------------------------------
-- watchlist: community-submitted flags. Only approved rows are public.
-- ---------------------------------------------------------------------------
create table public.watchlist (
  address        text primary key,
  status         text not null default 'pending' check (status in ('pending','approved','rejected')),
  reason_codes   text[] not null default '{}',
  evidence_urls  text[] not null default '{}',
  notes          text,
  submitted_by   text,
  created_at     timestamptz not null default now(),
  approved_at    timestamptz,
  constraint watchlist_reason_codes_valid check (
    reason_codes <@ array['DR01','DR02','DR03','DR04','EX01','BR01','MX01']::text[]
  )
);
create index watchlist_status_idx on public.watchlist (status);
comment on table public.watchlist is 'Flagged wallets. Only status=approved rows are public and trigger alerts.';

-- ---------------------------------------------------------------------------
-- communities + watched wallets (webhook URLs are secret, never public)
-- ---------------------------------------------------------------------------
create table public.communities (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null,
  discord_webhook_url  text not null,
  created_at           timestamptz not null default now()
);

create table public.watched_wallets (
  id            bigint generated always as identity primary key,
  community_id  uuid not null references public.communities(id) on delete cascade,
  address       text not null,
  created_at    timestamptz not null default now(),
  unique (community_id, address)
);
create index watched_wallets_address_idx on public.watched_wallets (address);

-- ---------------------------------------------------------------------------
-- reports: saved traces, public and shareable
-- ---------------------------------------------------------------------------
create table public.reports (
  id              uuid primary key default gen_random_uuid(),
  victim_address  text not null,
  trace_json      jsonb not null,
  summary         text,
  created_at      timestamptz not null default now(),
  community_id    uuid references public.communities(id) on delete set null
);
create index reports_victim_idx on public.reports (victim_address);

-- ---------------------------------------------------------------------------
-- disputes: the way out for false positives
-- ---------------------------------------------------------------------------
create table public.disputes (
  id          bigint generated always as identity primary key,
  address     text not null,
  message     text not null,
  contact     text,
  status      text not null default 'open' check (status in ('open','resolved','rejected')),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- helius_cache: 10 minute response cache for traces
-- ---------------------------------------------------------------------------
create table public.helius_cache (
  key         text primary key,
  response    jsonb not null,
  fetched_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.labels          enable row level security;
alter table public.watchlist       enable row level security;
alter table public.communities     enable row level security;
alter table public.watched_wallets enable row level security;
alter table public.reports         enable row level security;
alter table public.disputes        enable row level security;
alter table public.helius_cache    enable row level security;

create policy "labels are public" on public.labels
  for select to anon, authenticated using (true);

create policy "approved watchlist is public" on public.watchlist
  for select to anon, authenticated using (status = 'approved');

create policy "reports are public" on public.reports
  for select to anon, authenticated using (true);

-- No policies on communities, watched_wallets, disputes, helius_cache:
-- anon/authenticated get nothing; the service role bypasses RLS.
