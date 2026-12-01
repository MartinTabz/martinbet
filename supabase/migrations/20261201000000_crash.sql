-- Crash: a shared multiplayer round like roulette. Seeds come from their own hash chain, so the
-- hash of each crash round's seed is the previous crash round's seed.

alter table public.seed_chains add column game text not null default 'roulette' check (game in ('roulette', 'crash'));

create table public.crash_rounds (
  id bigint generated always as identity primary key,
  chain_id int not null references public.seed_chains (id),
  chain_index int not null,
  server_seed_hash text not null,
  server_seed text,
  status text not null default 'betting' check (status in ('betting', 'locked', 'running', 'finished', 'cancelled')),
  drand_round bigint,
  drand_randomness text,
  crash_x100 integer check (crash_x100 >= 100),
  betting_ends_at timestamptz,
  started_at timestamptz,
  total_bet bigint not null default 0,
  total_payout bigint not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (chain_id, chain_index)
);
create index crash_rounds_finished_idx on public.crash_rounds (id desc) where status = 'finished';

create table public.crash_bets (
  id bigint generated always as identity primary key,
  round_id bigint not null references public.crash_rounds (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount bigint not null check (amount > 0),
  auto_x100 integer check (auto_x100 >= 101),
  cashout_x100 integer,
  payout bigint,
  created_at timestamptz not null default now(),
  unique (round_id, user_id)
);
create index crash_bets_user_idx on public.crash_bets (user_id, id desc);

alter table public.crash_rounds enable row level security;
alter table public.crash_bets enable row level security;
-- No policies: read only through the game server.

-- Rounds nobody bet on are only interesting for a while; drop them after a week (every hour).
select cron.schedule(
  'martinbet-crash-cleanup',
  '17 * * * *',
  $$delete from public.crash_rounds r where r.created_at < now() - interval '7 days'
    and r.total_bet = 0 and not exists (select 1 from public.crash_bets b where b.round_id = r.id)$$
);
