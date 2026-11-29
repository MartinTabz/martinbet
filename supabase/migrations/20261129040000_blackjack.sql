-- Blackjack games. Like mines: the running game lives in the game server's memory, its state is
-- written here in the background (recovery after a restart) and money moves in single statements.

create table public.blackjack_games (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  bet bigint not null check (bet > 0),
  total_bet bigint not null,
  server_seed text not null,
  server_seed_hash text not null,
  client_seed text not null,
  state jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'finished')),
  payout bigint not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create unique index blackjack_games_one_active on public.blackjack_games (user_id) where status = 'active';
create index blackjack_games_user_idx on public.blackjack_games (user_id, id desc);

alter table public.blackjack_games enable row level security;
-- No policies: seeds of running games must never be readable through the API.
