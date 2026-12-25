'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { formatMartin, type LedgerItem, type MyStats } from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';
import { Amount, Money } from '@/components/ui/Coin';
import { Avatar } from '@/components/ui/Avatar';

const REASON: Record<LedgerItem['reason'], string> = {
  deposit: 'Vklad',
  bet: 'Sázka',
  payout: 'Výhra',
  refund: 'Vrácení sázky',
  admin: 'Úprava od admina',
  buyin: 'Buy-in (poker)',
  cashout: 'Výběr ze stolu',
};

export function Profile() {
  const me = useGame((s) => s.me);
  const balance = useGame((s) => s.balance);
  const balanceCzk = useGame((s) => s.balanceCzk);
  const status = useGame((s) => s.status);
  const [stats, setStats] = useState<MyStats | null>(null);
  const pushToast = useGame((s) => s.pushToast);
  /** null until the first page has loaded. */
  const [items, setItems] = useState<LedgerItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (before?: number) => {
    setLoading(true);
    try {
      const page = await request<LedgerItem[]>('ledger', { before });
      setItems((prev) => (before ? [...(prev ?? []), ...page] : page));
      setMore(page.length === 50);
      setError(null);
    } catch (e) {
      // The first page is loaded again with every change of the balance: a toast each time would be too much.
      if (before) pushToast({ kind: 'error', text: (e as Error).message });
      else setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    if (status !== 'online') return;
    request<MyStats>('stats').then(setStats, () => {});
    void load();
  }, [status, load, balance]);

  const net = stats ? stats.won - stats.wagered : 0;

  return (
    <div className="space-y-5">
      <div className="card flex items-center gap-4 p-5">
        {me && <Avatar src={me.avatar} name={me.name} className="size-14" />}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-extrabold">{me?.name ?? '…'}</h1>
          <p className="text-sm text-muted">{me?.role === 'admin' ? 'Admin' : 'Hráč'}</p>
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Zůstatek</p>
          <Amount cents={balance} className="text-xl font-extrabold" coinClass="size-5" />
          {balanceCzk > 0 && <Money cents={balanceCzk} currency="czk" className="text-base font-extrabold" />}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Sázek" value={stats ? stats.bets.toLocaleString('cs-CZ') : '–'} />
        <Stat label="Prosázeno" cents={stats?.wagered} />
        <Stat label="Vyhráno" cents={stats?.won} />
        <Stat label="Největší výhra" cents={stats?.biggestWin} />
        <Stat label="Bilance" cents={stats ? net : undefined} tone={net > 0 ? 'up' : net < 0 ? 'down' : undefined} />
      </div>

      <div className="card overflow-hidden">
        <h2 className="border-b border-line px-5 py-4 text-lg font-bold">Pohyby na účtu</h2>
        {items?.length === 0 && <p className="px-5 py-10 text-center text-sm text-dim">Zatím nic. Začni vkladem.</p>}
        {!items && !error && <p className="px-5 py-10 text-center text-sm text-dim">Načítám…</p>}
        {error && (
          <div className={clsx('px-5 text-center text-sm', items ? 'border-b border-line py-3' : 'py-10')}>
            <p className="font-semibold text-red-hi">Pohyby se nepodařilo načíst. {error}</p>
            <button onClick={() => void load()} disabled={loading || status !== 'online'} className="btn-ghost mt-3 rounded-lg px-4 py-2 text-sm">
              {loading ? 'Načítám…' : 'Zkusit znovu'}
            </button>
          </div>
        )}
        <ul className="divide-y divide-line">
          {items?.map((it) => {
            const round = it.ref?.startsWith('roulette:') ? it.ref.slice(9) : null;
            const minesGame = it.ref?.startsWith('mines:') ? it.ref.slice(6) : null;
            const bjGame = it.ref?.startsWith('blackjack:') ? it.ref.slice(10) : null;
            const plinkoDrop = it.ref?.startsWith('plinko:') ? it.ref.slice(7) : null;
            const diceRoll = it.ref?.startsWith('dice:') ? it.ref.slice(5) : null;
            const crashRound = it.ref?.startsWith('crash:') ? it.ref.slice(6) : null;
            const bjtRound = it.ref?.startsWith('bjstul:') ? it.ref.slice(7) : null;
            const pokerTable = it.ref?.startsWith('poker:') ? it.ref.slice(6) : null;
            const czk = it.currency === 'czk';
            return (
              <li key={it.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {REASON[it.reason]}
                    {round && (
                      <Link href={`/ferovost?kolo=${round}`} className="ml-2 text-xs font-semibold text-dim hover:text-gold">
                        kolo #{round}
                      </Link>
                    )}
                    {bjGame && (
                      <Link href={`/ferovost?blackjack=${bjGame}`} className="ml-2 text-xs font-semibold text-dim hover:text-gold">
                        Blackjack #{bjGame}
                      </Link>
                    )}
                    {bjtRound && (
                      <Link href={`/ferovost?bjstul=${bjtRound}`} className="ml-2 text-xs font-semibold text-dim hover:text-gold">
                        Blackjack stůl #{bjtRound}
                      </Link>
                    )}
                    {pokerTable && (
                      <Link href={`/poker/${pokerTable}`} className="ml-2 text-xs font-semibold text-dim hover:text-gold">
                        Poker · místnost #{pokerTable}
                      </Link>
                    )}
                    {crashRound && (
                      <Link href={`/ferovost?crash=${crashRound}`} className="ml-2 text-xs font-semibold text-dim hover:text-gold">
                        Crash #{crashRound}
                      </Link>
                    )}
                    {diceRoll && (
                      <Link href={`/ferovost?kostky=${diceRoll}`} className="ml-2 text-xs font-semibold text-dim hover:text-gold">
                        Kostky #{diceRoll}
                      </Link>
                    )}
                    {plinkoDrop && (
                      <Link href={`/ferovost?plinko=${plinkoDrop}`} className="ml-2 text-xs font-semibold text-dim hover:text-gold">
                        Plinko #{plinkoDrop}
                      </Link>
                    )}
                    {minesGame && (
                      <Link href={`/ferovost?mines=${minesGame}`} className="ml-2 text-xs font-semibold text-dim hover:text-gold">
                        Miny #{minesGame}
                      </Link>
                    )}
                  </p>
                  <p className="text-xs text-dim">{new Date(it.createdAt).toLocaleString('cs-CZ')}</p>
                </div>
                <span className={clsx('font-bold tabular-nums', it.delta > 0 ? 'text-green-hi' : czk ? 'text-silver' : 'text-fg')}>
                  {it.delta > 0 ? '+' : it.delta < 0 ? '−' : '±'}
                  {formatMartin(Math.abs(it.delta))}
                  {czk && <span className="ml-1 text-xs font-extrabold text-silver">Kč</span>}
                </span>
                <span className="hidden w-28 text-right text-xs tabular-nums text-dim sm:block">
                  {formatMartin(it.balanceAfter)}
                  {czk && ' Kč'}
                </span>
              </li>
            );
          })}
        </ul>
        {more && items && items.length > 0 && (
          <div className="border-t border-line p-3 text-center">
            <button onClick={() => void load(items.at(-1)?.id)} disabled={loading} className="btn-ghost rounded-lg px-4 py-2 text-sm">
              {loading ? 'Načítám…' : 'Načíst starší'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, cents, tone }: { label: string; value?: string; cents?: number; tone?: 'up' | 'down' }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <div className={clsx('mt-1 text-lg font-extrabold', tone === 'up' && 'text-green-hi', tone === 'down' && 'text-red-hi')}>
        {cents !== undefined ? <Amount cents={cents} /> : (value ?? '–')}
      </div>
    </div>
  );
}
