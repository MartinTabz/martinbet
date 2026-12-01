'use client';

import clsx from 'clsx';
import { Armchair, LogOut, WifiOff } from 'lucide-react';
import { formatMartin, type BjtMove, type BjtSeat, type BjtView } from '@martinbet/shared';
import { serverNow } from '@/lib/game/store';
import { Avatar } from '@/components/ui/Avatar';
import { Coin } from '@/components/ui/Coin';
import { Cards, TimerBar, ValuePill } from './parts';

const MOVE_LABEL: Record<BjtMove, string> = {
  bet: 'Vsadil',
  hit: 'Karta',
  stand: 'Stojí',
  double: 'Zdvojil',
  split: 'Rozdělil',
  insurance: 'Pojistil se',
  noInsurance: 'Bez pojištění',
  timeout: 'Čas vypršel · stojí',
};

export interface SeatProps {
  seat: BjtSeat;
  table: BjtView;
  meId: string | undefined;
  /** I may take this seat (it is free and I have less than 2 seats). */
  canSit: boolean;
  /** I may bet on this seat right now. */
  canBet: boolean;
  busy: boolean;
  onSit: () => void;
  onLeave: () => void;
  onBet: () => void;
}

export function Seat({ seat, table, meId, canSit, canBet, busy, onSit, onLeave, onBet }: SeatProps) {
  const mine = !!seat.user && seat.user.id === meId;
  const label = `Místo ${seat.index + 1}`;

  if (!seat.user) {
    return (
      <div className="flex min-w-0 flex-col items-center justify-end gap-2">
        <button
          type="button"
          onClick={onSit}
          disabled={!canSit || busy}
          className={clsx(
            'group flex w-full max-w-[11rem] flex-col items-center gap-1 rounded-xl border border-dashed px-2 py-3 text-xs font-bold transition-colors',
            canSit ? 'border-gold/50 text-gold hover:border-gold hover:bg-gold/5' : 'border-line text-dim',
          )}
        >
          <Armchair className="size-5" aria-hidden />
          {canSit ? 'Sednout si' : 'Volno'}
          <span className="text-[10px] font-semibold text-dim">{label}</span>
        </button>
      </div>
    );
  }

  const inRound = seat.bet > 0;
  const turn = table.turn?.seat === seat.index ? table.turn : null;
  const myTimer =
    table.deadline && table.timerMs && ((turn && table.phase === 'playing') || (table.phase === 'insurance' && seat.insurance === 'offered'))
      ? { deadline: table.deadline, total: table.timerMs }
      : null;
  const settled = table.phase === 'settled' && inRound && seat.payout !== null;
  const staked = seat.hands.reduce((s, h) => s + h.bet, 0) + seat.insuranceBet;
  const net = settled ? seat.payout! - staked : 0;
  const waiting = !inRound && table.phase !== 'idle' && table.phase !== 'betting';
  const move = seat.last && serverNow() - seat.last.at < 2400 ? seat.last : null;

  return (
    <div className={clsx('relative flex min-w-0 flex-col items-center justify-end gap-1.5 transition-opacity', waiting && 'opacity-55')}>
      {/* Hands */}
      {seat.hands.length > 0 && (
        <div className="bjt-seat flex flex-col items-center gap-1.5 sm:flex-row sm:items-end sm:gap-3">
          {seat.hands.map((h, i) => {
            const active = turn?.hand === i && table.phase === 'playing';
            return (
              <div
                key={i}
                className={clsx(
                  'flex flex-col items-center gap-1 transition-[opacity,transform] duration-300',
                  turn && seat.hands.length > 1 && !active && 'opacity-55',
                  active && '-translate-y-1',
                )}
              >
                <ValuePill cards={h.cards} result={h.result} active={active} natural={!h.split} />
                <Cards cards={h.cards} from="player" keyPrefix={`s${seat.index}h${i}`} />
                {seat.hands.length > 1 && (
                  <span className="flex items-center gap-0.5 text-[10px] font-bold tabular-nums text-muted">
                    <Coin className="size-3" />
                    {formatMartin(h.bet)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Player plate */}
      <div
        className={clsx(
          'relative w-full max-w-[11rem] rounded-xl border bg-panel/90 px-2 pb-1.5 pt-1.5 shadow-lg transition-colors',
          turn && table.phase === 'playing' ? 'border-gold shadow-[0_0_24px_-6px_rgb(245_184_46/0.6)]' : mine ? 'border-gold/40' : 'border-line',
        )}
      >
        {/* What the seat just did – everyone at the table sees it. */}
        {move && (
          <span
            key={move.at}
            className="bjt-move pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 whitespace-nowrap rounded-full border border-line bg-panel/95 px-2.5 py-1 text-[11px] font-extrabold text-fg shadow-xl"
          >
            {MOVE_LABEL[move.move]}
          </span>
        )}
        <div className="flex items-center gap-1.5">
          <span className="hidden sm:contents">
            <Avatar src={seat.user.avatar} name={seat.user.name} className="size-6" />
          </span>
          <span className={clsx('min-w-0 flex-1 truncate text-[11px] font-bold sm:text-xs', mine && 'text-gold-hi')} title={seat.user.name}>{seat.user.name}</span>
          {seat.away && <WifiOff className="size-3.5 shrink-0 text-dim" aria-label="Odpojen" />}
          {mine && (
            <button
              type="button"
              onClick={onLeave}
              disabled={busy || seat.leaving}
              title="Odejít od stolu"
              aria-label={`Odejít z místa ${seat.index + 1}`}
              className="grid size-6 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-raised hover:text-fg disabled:opacity-40"
            >
              <LogOut className="size-3.5" />
            </button>
          )}
        </div>
        <div className="mt-1 flex min-h-4 flex-wrap items-center justify-between gap-x-1 text-[11px] font-bold">
          {inRound ? (
            <span className="flex items-center gap-1 tabular-nums text-fg">
              <Coin className="size-3.5" />
              {formatMartin(seat.bet)}
              {seat.insurance === 'taken' && <span className="text-gold" title="Pojištěno">· P</span>}
            </span>
          ) : (
            <span className="truncate font-semibold text-dim">{waiting ? 'Čeká na další kolo' : seat.leaving ? 'Odchází' : 'Bez sázky'}</span>
          )}
          {settled && (
            <span className={clsx('tabular-nums', net > 0 ? 'text-green-hi' : net < 0 ? 'text-red-hi' : 'text-muted')}>
              {net > 0 ? '+' : net < 0 ? '−' : '±'}
              {formatMartin(Math.abs(net))}
            </span>
          )}
          {inRound && seat.leaving && !settled && <span className="font-semibold text-dim">odchází</span>}
        </div>
        {myTimer && <TimerBar deadline={myTimer.deadline} total={myTimer.total} className="mt-1.5" />}
      </div>

      {mine && canBet && (
        <button type="button" onClick={onBet} disabled={busy} className="btn-ghost h-7 rounded-lg border-gold/40 px-3 text-[11px] text-gold">
          Vsadit sem
        </button>
      )}
    </div>
  );
}
