-- Mines: selectable board size (5×5, 6×6, 7×7, 8×8).
alter table public.mines_games add column tiles smallint not null default 25 check (tiles in (25, 36, 49, 64));
alter table public.mines_games drop constraint mines_games_mines_check;
alter table public.mines_games add constraint mines_games_mines_check check (mines >= 1 and mines < tiles);
