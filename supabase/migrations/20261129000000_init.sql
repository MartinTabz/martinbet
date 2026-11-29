-- MartinBet initial schema.
-- Money is stored in hundredths of a Martin (bigint). All writes go through the game server
-- (direct Postgres connection); browsers only get narrow read access via RLS.

create type public.user_role as enum ('player', 'admin');
create type public.user_status as enum ('pending', 'active', 'banned');
create type public.ledger_reason as enum ('deposit', 'bet', 'payout', 'refund', 'admin');
create type public.roulette_color as enum ('red', 'black', 'green');
create type public.round_status as enum ('waiting', 'betting', 'locked', 'rolling', 'finished', 'cancelled');

-- Profiles ------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  discord_id text,
  username text not null,
  avatar_url text,
  role public.user_role not null default 'player',
  status public.user_status not null default 'pending',
  balance bigint not null default 0 check (balance >= 0),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  last_seen_at timestamptz
);

-- Create a profile when someone signs in with Discord for the first time.
-- The very first user becomes the active admin; everyone else waits for approval.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  first_user boolean;
begin
  perform pg_advisory_xact_lock(hashtext('martinbet:first-user'));
  first_user := not exists (select 1 from public.profiles where role = 'admin');
  insert into public.profiles (id, discord_id, username, avatar_url, role, status, approved_at)
  values (
    new.id,
    meta ->> 'provider_id',
    left(coalesce(meta -> 'custom_claims' ->> 'global_name', meta ->> 'full_name', meta ->> 'name', 'Hráč'), 32),
    meta ->> 'avatar_url',
    case when first_user then 'admin'::public.user_role else 'player'::public.user_role end,
    case when first_user then 'active'::public.user_status else 'pending'::public.user_status end,
    case when first_user then now() end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep name/avatar in sync with Discord on later logins.
create function public.handle_user_updated() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  update public.profiles set
    username = left(coalesce(meta -> 'custom_claims' ->> 'global_name', meta ->> 'full_name', meta ->> 'name', username), 32),
    avatar_url = coalesce(meta ->> 'avatar_url', avatar_url)
  where id = new.id;
  return new;
end $$;

create trigger on_auth_user_updated
  after update of raw_user_meta_data on auth.users
  for each row execute function public.handle_user_updated();

-- Ledger: every balance change ----------------------------------------------

create table public.ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  delta bigint not null,
  balance_after bigint not null,
  reason public.ledger_reason not null,
  ref text,
  created_at timestamptz not null default now()
);
create index ledger_user_idx on public.ledger (user_id, id desc);
create index ledger_deposit_idx on public.ledger (user_id, created_at) where reason = 'deposit';

-- Provably fair seed chains (secret never leaves the server) ----------------

create table public.seed_chains (
  id int generated always as identity primary key,
  secret text not null,
  length int not null,
  terminal_hash text not null,
  next_index int not null default 0,
  created_at timestamptz not null default now()
);

-- Roulette -------------------------------------------------------------------

create table public.roulette_rounds (
  id bigint generated always as identity primary key,
  chain_id int not null references public.seed_chains (id),
  chain_index int not null,
  server_seed_hash text not null,
  server_seed text,
  status public.round_status not null default 'waiting',
  drand_round bigint,
  drand_randomness text,
  result smallint check (result between 0 and 14),
  color public.roulette_color,
  roll_offset double precision,
  total_bet bigint not null default 0,
  total_payout bigint not null default 0,
  created_at timestamptz not null default now(),
  betting_ends_at timestamptz,
  finished_at timestamptz,
  unique (chain_id, chain_index)
);
create index roulette_rounds_finished_idx on public.roulette_rounds (id desc) where status = 'finished';

create table public.roulette_bets (
  id bigint generated always as identity primary key,
  round_id bigint not null references public.roulette_rounds (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  color public.roulette_color not null,
  amount bigint not null check (amount > 0),
  payout bigint,
  created_at timestamptz not null default now()
);
create index roulette_bets_round_idx on public.roulette_bets (round_id);
create index roulette_bets_user_idx on public.roulette_bets (user_id, id desc);

-- Row level security -----------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.ledger enable row level security;
alter table public.seed_chains enable row level security;
alter table public.roulette_rounds enable row level security;
alter table public.roulette_bets enable row level security;

create policy "own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy "own ledger" on public.ledger
  for select to authenticated using (user_id = (select auth.uid()));

create policy "finished rounds" on public.roulette_rounds
  for select to authenticated using (status = 'finished');

create policy "own bets" on public.roulette_bets
  for select to authenticated using (user_id = (select auth.uid()));

-- seed_chains: no policies → not readable through the API at all.

revoke insert, update, delete on all tables in schema public from anon, authenticated;
