-- Only a real Discord sign-in may use the allowlist.
--
-- `raw_user_meta_data` of an e-mail or anonymous sign-up is whatever the browser sent, so anybody could claim
-- a Discord ID from the allowlist and become an active admin. `raw_app_meta_data` is written by the auth
-- server: its provider is 'discord' only when Discord confirmed the account.
--
-- A claimed ID is not stored either – adding it to the allowlist later would approve the wrong profile. IDs
-- that were claimed before this migration are removed. Accounts that are already active stay active; list
-- them by hand (`status = 'active'` and a provider other than 'discord').

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  discord text := case when new.raw_app_meta_data ->> 'provider' = 'discord' then meta ->> 'provider_id' end;
  allowed_role public.user_role;
begin
  select a.role into allowed_role from public.discord_allowlist a where a.discord_id = discord;
  insert into public.profiles (id, discord_id, username, avatar_url, role, status, approved_at)
  values (
    new.id,
    discord,
    left(coalesce(meta -> 'custom_claims' ->> 'global_name', meta ->> 'full_name', meta ->> 'name', 'Hráč'), 32),
    meta ->> 'avatar_url',
    coalesce(allowed_role, 'player'),
    case when allowed_role is not null then 'active'::public.user_status else 'pending'::public.user_status end,
    case when allowed_role is not null then now() end
  );
  return new;
end $$;

update public.profiles p set discord_id = null
from auth.users u
where u.id = p.id and p.discord_id is not null and u.raw_app_meta_data ->> 'provider' is distinct from 'discord';
