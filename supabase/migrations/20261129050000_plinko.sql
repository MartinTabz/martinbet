-- Plinko drops. Each drop is settled in one statement (bet and payout together), so there is no
-- running state; the server seed is revealed right away.

create table public.plinko_drops (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  bet bigint not null check (bet > 0),
  risk text not null check (risk in ('low', 'medium', 'high', 'martin')),
  rows smallint not null check (rows between 8 and 16),
  slot smallint not null,
  multiplier_x100 integer not null,
  payout bigint not null,
  server_seed text not null,
  server_seed_hash text not null,
  client_seed text not null,
  created_at timestamptz not null default now()
);

create index plinko_drops_user_idx on public.plinko_drops (user_id, id desc);

alter table public.plinko_drops enable row level security;
-- No policies: read only through the game server.
