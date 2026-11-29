'use client';

import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Crown, Users } from 'lucide-react';
import { MAX_BET, MIN_BET, MULTIPLIER, parseMartin, toInput, type BetView, type Color } from '@martinbet/shared';
import { useGame } from '@/lib/game/store';
import { request } from '@/lib/game/socket';
import { Amount, Coin } from '@/components/ui/Coin';
import { Avatar } from '@/components/ui/Avatar';

const STORAGE_KEY = 'mb:bet-amount';

export function BetBoard() {
  const [input, setInput] = useState('10');
  const [pending, setPending] = useState<Color | null>(null);
  const balance = useGame((s) => s.balance);
  const phase = useGame((s) => s.round?.phase);
  const pushToast = useGame((s) => s.pushToast);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setInput(saved);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, input);
    } catch {}
  }, [input]);

  const amount = parseMartin(input);
  const open = phase === 'waiting' || phase === 'betting';
  const valid = amount !== null && amount >= MIN_BET && amount <= MAX_BET;

  const setCents = (c: number) => setInput(toInput(Math.max(0, Math.min(MAX_BET, Math.floor(c)))));
  const quick: [string, () => void][] = [
    ['Vymazat', () => setInput('')],
    ['+1', () => setCents((amount ?? 0) + 100)],
    ['+10', () => setCents((amount ?? 0) + 1_000)],
    ['+100', () => setCents((amount ?? 0) + 10_000)],
    ['+1 000', () => setCents((amount ?? 0) + 100_000)],
    ['½', () => setCents((amount ?? 0) / 2)],
    ['2×', () => setCents((amount ?? 0) * 2)],
    ['Max', () => setCents(balance)],
  ];

  async function bet(color: Color) {
    if (!valid || amount === null) {
      pushToast({ kind: 'error', text: 'Zadej sázku od 1 do 100 000 Martinů.' });
      return;
    }
    setPending(color);
    try {
      const { balance } = await request<{ balance: number }>('bet', { color, amount });
      useGame.setState({ balance });
    } catch (e) {
      pushToast({ kind: 'error', text: (e as Error).message });
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
        <label className="flex h-11 flex-1 items-center gap-2 rounded-lg border border-line bg-bg px-3 focus-within:border-gold/60">
          <Coin className="size-5" />
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            inputMode="decimal"
            placeholder="Částka"
            aria-label="Výše sázky v Martinech"
            className={clsx('w-full bg-transparent text-base font-bold tabular-nums outline-none placeholder:text-dim', !valid && input && 'text-red-hi')}
          />
        </label>
        <div className="grid grid-cols-4 gap-1.5 sm:flex">
          {quick.map(([label, fn]) => (
            <button key={label} onClick={fn} className="btn-ghost h-9 rounded-md px-2.5 text-xs sm:h-11 sm:px-3">
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {(['red', 'green', 'black'] as const).map((c) => (
          <Column key={c} color={c} disabled={!open || pending !== null} loading={pending === c} onBet={() => bet(c)} />
        ))}
      </div>
    </div>
  );
}

const LABEL: Record<Color, string> = { red: 'Červená', green: 'Zelená', black: 'Černá' };

function Column({ color, disabled, loading, onBet }: { color: Color; disabled: boolean; loading: boolean; onBet: () => void }) {
  const round = useGame((s) => s.round);
  const last = useGame((s) => s.lastFinished);
  const meId = useGame((s) => s.me?.id);

  const bets = useMemo(() => {
    // One row per player, summed.
    const byUser = new Map<string, BetView>();
    for (const b of round?.bets ?? []) {
      if (b.color !== color) continue;
      const prev = byUser.get(b.user.id);
      byUser.set(b.user.id, prev ? { ...prev, amount: prev.amount + b.amount } : b);
    }
    return [...byUser.values()].sort((a, b) => b.amount - a.amount);
  }, [round?.bets, color]);
  const total = bets.reduce((s, b) => s + b.amount, 0);

  const settled = round?.phase === 'finished' && last?.id === round.id;
  const won = settled && last.color === color;
  const lost = settled && last.color !== color;

  return (
    <div className={clsx('card overflow-hidden transition-opacity duration-500', lost && 'opacity-50')}>
      <button
        onClick={onBet}
        disabled={disabled}
        className={clsx(
          'flex h-14 w-full items-center justify-between px-4 text-white transition enabled:hover:brightness-110 enabled:active:translate-y-px disabled:cursor-not-allowed disabled:saturate-50',
          color === 'red' && 'bg-gradient-to-b from-red-hi to-red',
          color === 'black' && 'bg-gradient-to-b from-black-hi to-black',
          color === 'green' && 'bg-gradient-to-b from-green-hi to-green',
        )}
      >
        <span className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide">
          {color === 'green' && <Crown className="size-4" strokeWidth={2.6} />}
          {loading ? 'Sázím…' : `Vsadit · ${LABEL[color]}`}
        </span>
        <span className="rounded-md bg-black/25 px-2 py-1 text-sm font-extrabold">{MULTIPLIER[color]}×</span>
      </button>

      <div className="flex items-center justify-between border-b border-line px-4 py-2.5 text-xs font-bold text-muted">
        <span className="flex items-center gap-1.5">
          <Users className="size-3.5" /> {bets.length}
        </span>
        <Amount cents={won ? total * MULTIPLIER[color] : total} className={clsx('text-sm', won ? 'text-gold-hi' : 'text-fg')} coinClass="size-3.5" />
      </div>

      <ul className="max-h-72 min-h-14 overflow-y-auto p-1.5 md:min-h-24">
        {bets.length === 0 && <li className="py-3 text-center md:py-6 text-xs font-semibold text-dim">Zatím žádné sázky</li>}
        {bets.map((b) => (
          <li
            key={b.user.id}
            className={clsx('flex animate-fade-up items-center gap-2.5 rounded-md px-2.5 py-1.5', b.user.id === meId && 'bg-gold/8')}
          >
            <Avatar src={b.user.avatar} name={b.user.name} className="size-6" />
            <span className={clsx('flex-1 truncate text-sm font-semibold', b.user.id === meId && 'text-gold-hi')}>{b.user.name}</span>
            <Amount
              cents={won ? b.amount * MULTIPLIER[color] : b.amount}
              className={clsx('text-sm font-bold', won ? 'text-green-hi' : lost ? 'text-dim line-through decoration-1' : 'text-fg')}
              coinClass="size-3.5"
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
