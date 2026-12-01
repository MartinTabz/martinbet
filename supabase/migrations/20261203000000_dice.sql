-- Dice (Kostky) rolls. Each roll is settled in one statement (bet and payout together), so there is
-- no running state; the server seed is revealed right away. Roll and target are in hundredths.

create table public.dice_rolls (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  bet bigint not null check (bet > 0),
  side text not null check (side in ('over', 'under')),
  target smallint not null check (target between 1 and 9999),
  roll smallint not null check (roll between 0 and 9999),
  multiplier_x10000 integer not null,
  payout bigint not null,
  server_seed text not null,
  server_seed_hash text not null,
  client_seed text not null,
  created_at timestamptz not null default now()
);

create index dice_rolls_user_idx on public.dice_rolls (user_id, id desc);

alter table public.dice_rolls enable row level security;
-- No policies: read only through the game server.
