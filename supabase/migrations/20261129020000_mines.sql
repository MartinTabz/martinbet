-- Mines games. The game server keeps active games in memory and writes reveals here in the
-- background; this table is the record and the recovery source after a restart.

create table public.mines_games (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  bet bigint not null check (bet > 0),
  mines smallint not null check (mines between 1 and 24),
  server_seed text not null,
  server_seed_hash text not null,
  client_seed text not null,
  revealed smallint[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'cashed', 'busted')),
  payout bigint not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

-- At most one running game per player.
create unique index mines_games_one_active on public.mines_games (user_id) where status = 'active';
create index mines_games_user_idx on public.mines_games (user_id, id desc);

alter table public.mines_games enable row level security;
-- No policies: server seeds of running games must never be readable through the API.
