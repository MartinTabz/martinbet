-- Kč (second currency, only from an admin, only for games against other players) and Texas Hold'em poker.
-- Poker chips at a table are money of the room's currency: `poker_seats.stack` always holds the stack at
-- the start of the running hand, the end of a hand writes all stacks in one transaction.

-- Kč ---------------------------------------------------------------------------

alter table public.profiles add column balance_czk bigint not null default 0 check (balance_czk >= 0);

alter table public.ledger add column currency text not null default 'martin' check (currency in ('martin', 'czk'));
alter type public.ledger_reason add value if not exists 'buyin';
alter type public.ledger_reason add value if not exists 'cashout';

-- Poker ------------------------------------------------------------------------

alter table public.seed_chains drop constraint seed_chains_game_check;
alter table public.seed_chains add constraint seed_chains_game_check check (game in ('roulette', 'crash', 'blackjack', 'poker'));

create table public.poker_tables (
  id int generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 40),
  currency text not null check (currency in ('martin', 'czk')),
  small_blind bigint not null check (small_blind > 0),
  big_blind bigint not null check (big_blind >= small_blind),
  min_buyin bigint not null check (min_buyin >= big_blind),
  max_buyin bigint not null check (max_buyin >= min_buyin),
  seats smallint not null check (seats between 2 and 9),
  decision_ms int not null check (decision_ms between 10000 and 60000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- Set when an admin closes the room; the room is gone once nobody sits there.
  closed_at timestamptz
);

create table public.poker_seats (
  table_id int not null references public.poker_tables (id) on delete cascade,
  seat smallint not null check (seat between 0 and 8),
  user_id uuid not null references public.profiles (id) on delete cascade,
  stack bigint not null check (stack >= 0),
  sat_at timestamptz not null default now(),
  primary key (table_id, seat),
  unique (table_id, user_id)
);
create index poker_seats_user_idx on public.poker_seats (user_id);

create table public.poker_hands (
  id bigint generated always as identity primary key,
  table_id int not null references public.poker_tables (id) on delete cascade,
  chain_id int not null references public.seed_chains (id),
  chain_index int not null,
  server_seed_hash text not null,
  server_seed text,
  status text not null default 'playing' check (status in ('playing', 'finished', 'cancelled')),
  drand_round bigint,
  drand_randomness text,
  button smallint not null,
  small_blind bigint not null,
  big_blind bigint not null,
  -- Players in dealing order: seat, user, cards, start/end stack, folded, hand name.
  players jsonb not null,
  board jsonb,
  pot bigint not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (chain_id, chain_index)
);
create index poker_hands_table_idx on public.poker_hands (table_id, id desc);
create index poker_hands_open_idx on public.poker_hands (id) where status = 'playing';

alter table public.poker_tables enable row level security;
alter table public.poker_seats enable row level security;
alter table public.poker_hands enable row level security;
-- No policies: read only through the game server.

-- Chat of a poker room (null = the global chat).
alter table public.chat_messages add column room text;
create index chat_messages_room_idx on public.chat_messages (room, created_at desc);
