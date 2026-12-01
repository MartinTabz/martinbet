-- Blackjack table: a shared table with 3 seats, played in rounds. Seeds come from their own hash
-- chain (like crash). The running round lives in the game server's memory; money moves in single
-- statements and the whole round is paid out in one transaction.

alter table public.seed_chains drop constraint seed_chains_game_check;
alter table public.seed_chains add constraint seed_chains_game_check check (game in ('roulette', 'crash', 'blackjack'));

create table public.blackjack_rounds (
  id bigint generated always as identity primary key,
  chain_id int not null references public.seed_chains (id),
  chain_index int not null,
  server_seed_hash text not null,
  server_seed text,
  status text not null default 'betting' check (status in ('betting', 'playing', 'finished', 'cancelled')),
  drand_round bigint,
  drand_randomness text,
  -- Number of cards used and the dealer's final cards (for verification).
  cards_drawn int not null default 0,
  dealer jsonb,
  total_bet bigint not null default 0,
  total_payout bigint not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (chain_id, chain_index)
);
create index blackjack_rounds_open_idx on public.blackjack_rounds (id) where status in ('betting', 'playing');

create table public.blackjack_bets (
  id bigint generated always as identity primary key,
  round_id bigint not null references public.blackjack_rounds (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  seat smallint not null check (seat between 0 and 2),
  -- Base bet; total_bet also holds doubles, splits and insurance.
  bet bigint not null check (bet > 0),
  total_bet bigint not null,
  insurance bigint not null default 0,
  payout bigint,
  hands jsonb,
  created_at timestamptz not null default now(),
  unique (round_id, seat)
);
create index blackjack_bets_user_idx on public.blackjack_bets (user_id, id desc);

alter table public.blackjack_rounds enable row level security;
alter table public.blackjack_bets enable row level security;
-- No policies: read only through the game server.
