-- Optional persistence for SignalDesk. Run in the Supabase SQL editor, then set
-- SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Vercel. The app works without it.

create table if not exists market_fetches (
  id bigint generated always as identity primary key,
  kind text not null,            -- price | news | filing
  key text not null,             -- ticker or NSE symbol
  source text not null,
  endpoint text not null,        -- exact request, so every number can be reproduced
  fetched_at timestamptz not null,
  payload jsonb not null
);

create table if not exists debates (
  id uuid primary key default gen_random_uuid(),
  symbol text not null,
  created_at timestamptz not null,
  plain_summary text,
  payload jsonb not null
);

create table if not exists claims (
  id bigint generated always as identity primary key,
  debate_id uuid references debates(id) on delete cascade,
  role text not null,            -- bull | bear | skeptic
  claim text not null,
  evidence_id text not null,
  quote text not null,
  verified boolean not null,
  reason text
);

create table if not exists forecasts (
  id bigint generated always as identity primary key,
  debate_id uuid references debates(id) on delete cascade,
  symbol text not null,
  question_id text not null,     -- beat_nifty | close_higher | fall_7pct
  question text not null,
  probability numeric not null,
  base_rate numeric not null,
  created_at timestamptz not null,
  outcome boolean,               -- filled in after 20 trading days
  brier numeric
);

create table if not exists feed_items (
  id bigint generated always as identity primary key,
  status text not null,          -- accepted | provisional | held | rejected
  created_at timestamptz not null,
  payload jsonb not null
);

-- Server-side access only (service role). Keep RLS on so the anon key cannot read or write.
alter table market_fetches enable row level security;
alter table debates enable row level security;
alter table claims enable row level security;
alter table forecasts enable row level security;
alter table feed_items enable row level security;
