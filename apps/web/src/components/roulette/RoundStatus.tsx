'use client';

import clsx from 'clsx';
import { Crown, Hourglass, Loader2, Lock, Timer } from 'lucide-react';
import { MULTIPLIER, TIMING, formatMartin, type Color } from '@martinbet/shared';
import { useGame } from '@/lib/game/store';
import { useServerNow } from '@/lib/game/useNow';
import { Amount, Coin } from '@/components/ui/Coin';

const COLOR_NAME: Record<Color, string> = { red: 'červená', black: 'černá', green: 'zelená' };
const COLOR_TEXT: Record<Color, string> = { red: 'text-red-hi', black: 'text-fg', green: 'text-green-hi' };
const TILE: Record<Color, string> = { red: 'tile-red', black: 'tile-black', green: 'tile-green' };
const BAR: Record<Color, string> = { red: 'bg-red', black: 'bg-black-hi', green: 'bg-green' };

const CAPTION = 'text-[10px] font-bold uppercase tracking-wider';

export function RoundStatus() {
  const round = useGame((s) => s.round);
  const last = useGame((s) => s.lastFinished);
  const meId = useGame((s) => s.me?.id);
  const now = useServerNow(round?.phase === 'betting');

  let badge: React.ReactNode = <Loader2 className="size-5 text-muted motion-safe:animate-spin" aria-hidden />;
  let title: React.ReactNode = 'Připojuji…';
  let sub: React.ReactNode = 'Chvilku strpení';
  let right: React.ReactNode = null;
  let bar: React.ReactNode = null;
  let frame = 'border-line';

  if (round) {
    switch (round.phase) {
      case 'waiting':
        badge = <Hourglass className="size-5 text-gold" aria-hidden />;
        title = 'Čeká se na první sázku';
        sub = `Jakmile někdo vsadí, spustí se odpočet ${TIMING.bettingMs / 1000} s`;
        bar = <div className="h-full rounded-full bg-gold/25" />;
        break;

      case 'betting': {
        const left = Math.max(0, (round.bettingEndsAt ?? now) - now);
        const urgent = left <= 3_000;
        badge = <Timer className={clsx('size-5', urgent ? 'text-red-hi' : 'text-gold')} aria-hidden />;
        title = urgent ? 'Poslední šance vsadit' : 'Sázky jsou otevřené';
        sub = 'Vyber částku a barvu';
        right = (
          <>
            <p className={clsx(CAPTION, 'text-muted')}>Točí se za</p>
            <p className={clsx('mt-0.5 font-extrabold tabular-nums leading-none', urgent ? 'text-red-hi motion-safe:animate-urgent' : 'text-gold-hi')}>
              <span className="text-[28px] sm:text-3xl">{(left / 1000).toFixed(1).replace('.', ',')}</span>
              <span className="ml-1 text-sm">s</span>
            </p>
          </>
        );
        bar = (
          <div
            className={clsx('h-full origin-left rounded-full transition-transform duration-75 ease-linear', urgent ? 'bg-red-hi' : 'bg-gold')}
            style={{ transform: `scaleX(${Math.min(1, left / TIMING.bettingMs)})` }}
          />
        );
        break;
      }

      case 'locked':
        badge = <Lock className="size-5 text-muted" aria-hidden />;
        title = 'Sázky se uzavírají';
        sub = 'Za okamžik se roztočí';
        bar = <div className="h-full rounded-full bg-dim" />;
        break;

      case 'rolling':
        badge = <Loader2 className="size-5 text-gold motion-safe:animate-spin" aria-hidden />;
        title = 'Točí se…';
        sub = 'Sázky jsou uzavřené';
        bar = <div className="h-full w-1/4 rounded-full bg-gradient-to-r from-transparent via-gold to-transparent motion-safe:animate-sweep" />;
        break;

      case 'finished':
        // Joined while a result was on screen: we know the round is over, just not how it ended.
        badge = <Hourglass className="size-5 text-muted" aria-hidden />;
        title = 'Kolo skončilo';
        sub = 'Další kolo začíná za chvíli';
        bar = <div className="h-full rounded-full bg-dim" />;
        if (last?.id === round.id) {
          const mine = round.bets.filter((b) => b.user.id === meId);
          const staked = mine.reduce((s, b) => s + b.amount, 0);
          const payout = mine.filter((b) => b.color === last.color).reduce((s, b) => s + b.amount, 0) * MULTIPLIER[last.color];

          badge = (
            <span className={clsx('grid size-full place-items-center rounded-[inherit] text-lg font-extrabold text-white motion-safe:animate-pop', TILE[last.color])}>
              {last.color === 'green' ? <Crown className="size-5" strokeWidth={2.6} aria-hidden /> : last.number}
            </span>
          );
          title = (
            <>
              Padlo {last.number} · <span className={COLOR_TEXT[last.color]}>{COLOR_NAME[last.color]}</span>
            </>
          );
          bar = <div className={clsx('h-full rounded-full', BAR[last.color])} />;
          if (payout > 0) {
            frame = 'border-gold/60';
            right = (
              <div className="motion-safe:animate-fade-up">
                <p className={clsx(CAPTION, 'text-gold')}>Tvoje výhra</p>
                <Amount cents={payout} className="mt-0.5 text-lg font-extrabold leading-none text-gold-hi sm:text-xl" coinClass="size-4" />
              </div>
            );
          } else if (staked > 0) {
            right = (
              <div className="motion-safe:animate-fade-up">
                <p className={clsx(CAPTION, 'text-muted')}>Tentokrát nic</p>
                <p className="mt-1 flex items-center justify-end gap-1.5 text-sm font-bold tabular-nums leading-none text-muted">
                  <Coin className="size-3.5 opacity-70" />−{formatMartin(staked)}
                </p>
              </div>
            );
          }
        }
        break;
    }
  }

  return (
    <div className={clsx('rounded-xl border bg-bg px-3 py-2.5 transition-colors duration-300 sm:px-4 sm:py-3', frame)}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-raised">{badge}</span>
        <div className="min-w-0 flex-1">
          <p role="status" className="text-sm font-extrabold leading-tight text-balance sm:text-base">
            {title}
          </p>
          <p className="mt-0.5 text-xs font-medium text-muted">{sub}</p>
        </div>
        {right && <div className="shrink-0 text-right">{right}</div>}
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden>
        {bar}
      </div>
    </div>
  );
}
