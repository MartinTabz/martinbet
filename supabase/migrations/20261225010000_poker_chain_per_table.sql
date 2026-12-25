-- Every poker room gets its own seed chain.
--
-- In a chain, the public hash of the next hand is the secret seed of the hand before it. With one chain for
-- all rooms, a hand opened in room B published the seed of the hand still being played in room A – and with
-- it all hole cards and the board. Hands of one room never overlap, so a chain per room is safe.
--
-- Chains without a room stay for the other games; the old shared poker chain keeps its finished hands
-- verifiable and is never used again.
--
-- Apply before deploying the game server that uses it.

alter table public.seed_chains
  add column table_id int references public.poker_tables (id) on delete set null;

create index seed_chains_table_idx on public.seed_chains (table_id) where table_id is not null;
