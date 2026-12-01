'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Loader2 } from 'lucide-react';
import { type Card, type PokerCurrency, type PokerView } from '@martinbet/shared';
import { usePoker } from '@/lib/game/poker';
import { useGame } from '@/lib/game/store';
import { PlayingCard } from '@/components/blackjack/PlayingCard';
import { PokerSeat } from './PokerSeat';
import { Chips } from './Chips';
import { chips, slotOf, stadiumSpots, towards } from './layout';

const sameCard = (a: Card, b: Card) => a.rank === b.rank && a.suit === b.suit;

/** Fits the oval into the available space; portrait on narrow screens. */
function useFelt() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0, portrait: false });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      const portrait = width / Math.max(1, height) < 0.95;
      const small = width < 640;
      // Room for the seats sitting on the rail.
      const padX = portrait ? (small ? 56 : 64) : small ? 56 : 84;
      const padY = portrait ? (small ? 64 : 76) : small ? 58 : 74;
      const aw = Math.max(0, width - 2 * padX);
      const ah = Math.max(0, height - 2 * padY);
      const fit = aw / Math.max(1, ah);
      const ratio = portrait ? Math.min(0.8, Math.max(0.52, fit)) : Math.min(2.1, Math.max(1.55, fit));
      let w = aw;
      let h = w / ratio;
      if (h > ah) {
        h = ah;
        w = h * ratio;
      }
      setBox({ w, h, portrait });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, box };
}

export function PokerTable({ table, onSit }: { table: PokerView; onSit: (seat: number) => void }) {
  const meId = useGame((s) => s.me?.id);
  const hole = usePoker((s) => s.hole);
  const { ref, box } = useFelt();
  const n = table.config.seats;
  const mine = table.seats.find((s) => s.user?.id === meId)?.index ?? null;
  const currency = table.config.currency;
  const showdown = table.phase === 'showdown';
  const winningCards = showdown ? table.seats.filter((s) => s.won > 0 && s.best).flatMap((s) => s.best!) : [];

  // Seats sit on the outer edge of the rail; bets and the dealer button on the way to the centre.
  const spots = useMemo(() => stadiumSpots(n, box.w, box.h), [n, box.w, box.h]);
  const spotOf = (seat: number) => spots[slotOf(seat, n, mine)]!;

  return (
    <div ref={ref} className="relative size-full">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ width: box.w, height: box.h }}>
        {/* rail + felt (the rail is equally thick all around) */}
        <div className="pk-rail absolute inset-0 rounded-[999px]" style={{ padding: Math.round(Math.max(7, Math.min(16, Math.min(box.w, box.h) * 0.035))) }}>
          <div className="pk-felt size-full rounded-[999px]" />
        </div>

        {/* center: pots, board, status */}
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 sm:gap-3">
          <Pots table={table} currency={currency} />
          <span className="pointer-events-none -mb-1 select-none text-lg font-extrabold italic tracking-tight text-white/[0.07] sm:-mb-2 sm:text-3xl" aria-hidden>
            MartinBet
          </span>
          <div className="pk-board flex gap-1 sm:gap-1.5">
            {Array.from({ length: 5 }, (_, i) => {
              const c = table.board[i];
              return c ? (
                <div key={`${table.handId}-${i}`} className={clsx('transition-[opacity,transform] duration-300', showdown && winningCards.length && !winningCards.some((w) => sameCard(w, c)) && 'opacity-45')}>
                  <PlayingCard card={c} from="dealer" className={clsx('pk-deal', showdown && winningCards.some((w) => sameCard(w, c)) && 'rounded-[10%/7%] ring-2 ring-gold')} />
                </div>
              ) : (
                <div key={i} className="bj-card rounded-[10%/7%] border border-dashed border-white/10" />
              );
            })}
          </div>
          <Status table={table} />
        </div>

        {/* bets in front of the seats */}
        {table.seats.map((s) => {
          if (s.bet <= 0) return null;
          const p = towards(spotOf(s.index), box.portrait ? 0.6 : 0.62);
          return (
            <div key={`bet-${s.index}`} className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
              <Chips amount={s.bet} currency={currency} />
            </div>
          );
        })}

        {/* dealer button */}
        {table.button !== null && (
          (() => {
            const sp = spotOf(table.button);
            const c = towards(sp, box.portrait ? 0.72 : 0.76);
            // A little along the rail (clockwise) from its seat.
            const p = { x: c.x + ((sp.tx * 34) / Math.max(1, box.w)) * 100, y: c.y + ((sp.ty * 34) / Math.max(1, box.h)) * 100 };
            return (
              <div
                className="absolute z-10 grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-[#d9dadf] bg-white text-[11px] font-black text-[#1b1c22] shadow-lg transition-[left,top] duration-500 sm:size-7 sm:text-xs"
                style={{ left: `${p.x}%`, top: `${p.y}%` }}
                title="Dealer"
              >
                D
              </div>
            );
          })()
        )}

        {/* seats */}
        {table.seats.map((s) => {
          const p = spotOf(s.index);
          return (
            <div key={s.index} className="absolute z-20 -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
              <PokerSeat
                seat={s}
                table={table}
                me={s.user?.id === meId}
                hole={s.user?.id === meId && hole?.handId === table.handId ? hole.cards : null}
                canSit={mine === null && !table.closing}
                onSit={() => onSit(s.index)}
                blind={table.handId !== null && table.phase !== 'waiting' ? (s.index === table.sbSeat ? 'SB' : s.index === table.bbSeat ? 'BB' : null) : null}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Pots({ table, currency }: { table: PokerView; currency: PokerCurrency }) {
  const pots = table.pots.filter((p) => p.amount > 0);
  const bets = table.seats.reduce((s, x) => s + x.bet, 0);
  const total = pots.reduce((s, p) => s + p.amount, 0) + bets;
  if (total === 0) return <div className="h-7 sm:h-8" />;
  const winnerNames = (seats: number[] | null) =>
    seats
      ?.map((i) => table.seats[i]?.user?.name)
      .filter(Boolean)
      .join(', ');
  return (
    <div className="flex flex-col items-center gap-1">
      {bets > 0 && pots.length > 0 && (
        <span className="rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white/70 sm:text-xs">
          Celkem {chips(total)}
          {currency === 'czk' ? ' Kč' : ''}
        </span>
      )}
      <div className="flex flex-wrap justify-center gap-1.5">
        {pots.map((p, i) => (
          <div key={i} className="flex flex-col items-center">
            <Chips amount={p.amount} currency={currency} label={pots.length > 1 ? (i === 0 ? 'Hlavní' : `Vedlejší ${i}`) : undefined} big />
            {table.phase === 'showdown' && p.winners?.length ? (
              <span className="mt-0.5 max-w-36 truncate text-[10px] font-bold text-gold-hi sm:text-xs">{winnerNames(p.winners)}</span>
            ) : null}
          </div>
        ))}
        {pots.length === 0 && bets > 0 && <div className="h-7 sm:h-8" />}
      </div>
    </div>
  );
}

function Status({ table }: { table: PokerView }) {
  const seated = table.seats.filter((s) => s.user && !s.sittingOut && !s.away && s.stack > 0).length;
  let text: React.ReactNode = null;
  if (table.closing && table.phase === 'waiting') text = 'Místnost se zavírá';
  else if (table.phase === 'waiting') text = seated >= 2 ? 'Další hra za chvíli…' : 'Čeká se na hráče (aspoň 2)';
  else if (table.phase === 'shuffling')
    text = (
      <span className="inline-flex items-center gap-1.5">
        <Loader2 className="size-3.5 animate-spin" /> Míchám karty{table.drandRound ? ` · drand #${table.drandRound}` : ''}
      </span>
    );
  if (!text) return <div className="h-5" />;
  return <p className="rounded-full bg-black/35 px-3 py-1 text-[11px] font-bold text-white/80 sm:text-xs">{text}</p>;
}
