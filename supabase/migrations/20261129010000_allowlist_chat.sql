-- Discord allowlist (auto-approve on first login) and a 12-hour chat.

create table public.discord_allowlist (
  discord_id text primary key check (discord_id ~ '^[0-9]{5,25}$'),
  role public.user_role not null default 'player',
  note text,
  created_at timestamptz not null default now()
);
alter table public.discord_allowlist enable row level security;
-- No policies: only the game server (direct connection) reads it.

insert into public.discord_allowlist (discord_id, role, note) values
  ('345521602542436352', 'admin', 'Martin'),
  ('1500499245474648146', 'player', 'Steven Goodwin'),
  ('484625479752613899', 'player', 'Maty Hartman'),
  ('1382761674490118194', 'player', 'Alexandr Kos'),
  ('506899564880461853', 'player', 'Dominik Huček'),
  ('435862888767291402', 'player', 'Vladyslav Vološčuk');

-- New users: allowlisted Discord IDs are active right away (with their role); everyone else waits.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  allowed_role public.user_role;
begin
  select a.role into allowed_role from public.discord_allowlist a where a.discord_id = meta ->> 'provider_id';
  insert into public.profiles (id, discord_id, username, avatar_url, role, status, approved_at)
  values (
    new.id,
    meta ->> 'provider_id',
    left(coalesce(meta -> 'custom_claims' ->> 'global_name', meta ->> 'full_name', meta ->> 'name', 'Hráč'), 32),
    meta ->> 'avatar_url',
    coalesce(allowed_role, 'player'),
    case when allowed_role is not null then 'active'::public.user_status else 'pending'::public.user_status end,
    case when allowed_role is not null then now() end
  );
  return new;
end $$;

-- Users who already signed in and wait for approval.
update public.profiles p
set status = 'active', role = a.role, approved_at = coalesce(p.approved_at, now())
from public.discord_allowlist a
where p.discord_id = a.discord_id and p.status = 'pending';

-- Chat ------------------------------------------------------------------------

create table public.chat_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index chat_messages_created_idx on public.chat_messages (created_at desc);
create index chat_messages_user_idx on public.chat_messages (user_id);
alter table public.chat_messages enable row level security;
-- No policies: messages flow through the game server.

-- Delete messages older than 12 hours, every 10 minutes (pg_cron runs inside Supabase).
create extension if not exists pg_cron;
select cron.schedule(
  'martinbet-chat-cleanup',
  '*/10 * * * *',
  $$delete from public.chat_messages where created_at < now() - interval '12 hours'$$
);
