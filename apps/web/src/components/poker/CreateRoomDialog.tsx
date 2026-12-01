'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { POKER_MAX_SEATS, POKER_MIN_SEATS, POKER_TIMING, parseMartin, pokerConfigError, type PokerConfig, type PokerCurrency } from '@martinbet/shared';
import { createRoom, usePoker } from '@/lib/game/poker';
import { Dialog } from '@/components/ui/Dialog';
import { Coin, CzkCoin } from '@/components/ui/Coin';

/** Admin: a new poker room. Amounts are typed in Martins / Kč. */
export function CreateRoomDialog({ onClose }: { onClose: () => void }) {
  const busy = usePoker((s) => s.busy);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<PokerCurrency>('martin');
  const [sb, setSb] = useState('1');
  const [bb, setBb] = useState('2');
  const [minBuy, setMinBuy] = useState('40');
  const [maxBuy, setMaxBuy] = useState('200');
  const [seats, setSeats] = useState(6);
  const [secs, setSecs] = useState(POKER_TIMING.decisionDefaultMs / 1000);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const nums = [sb, bb, minBuy, maxBuy].map(parseMartin);
    if (nums.some((x) => x === null || x <= 0)) {
      setError('Částky zadej jako kladná čísla (např. 1 nebo 0,50).');
      return;
    }
    const [smallBlind, bigBlind, minBuyIn, maxBuyIn] = nums as number[];
    const config: PokerConfig = { name: name.trim(), currency, smallBlind: smallBlind!, bigBlind: bigBlind!, minBuyIn: minBuyIn!, maxBuyIn: maxBuyIn!, seats, decisionMs: secs * 1000 };
    const err = pokerConfigError(config);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    if (await createRoom(config)) onClose();
  }

  const unit = currency === 'czk' ? 'Kč' : 'Martinů';

  return (
    <Dialog title="Nová místnost" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Název">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Např. Páteční stůl" autoFocus className="pk-input" />
        </Field>

        <Field label="Hraje se o" group>
          <div className="grid grid-cols-2 gap-2">
            {(['martin', 'czk'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCurrency(c)}
                className={clsx(
                  'flex h-11 items-center justify-center gap-2 rounded-lg border text-sm font-bold transition-colors',
                  currency === c
                    ? c === 'czk'
                      ? 'border-silver/60 bg-silver/10 text-silver-hi'
                      : 'border-gold/60 bg-gold/10 text-gold-hi'
                    : 'border-line bg-bg text-muted hover:text-fg',
                )}
              >
                {c === 'czk' ? <CzkCoin /> : <Coin />}
                {c === 'czk' ? 'Kč' : 'Martiny'}
              </button>
            ))}
          </div>
          {currency === 'czk' && <p className="mt-1.5 text-xs text-muted">Kč si hráči nedobijí – dostanou je jen od admina.</p>}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={`Small blind (${unit})`}>
            <input value={sb} onChange={(e) => setSb(e.target.value)} inputMode="decimal" className="pk-input" />
          </Field>
          <Field label={`Big blind (${unit})`}>
            <input value={bb} onChange={(e) => setBb(e.target.value)} inputMode="decimal" className="pk-input" />
          </Field>
          <Field label={`Min. buy-in (${unit})`}>
            <input value={minBuy} onChange={(e) => setMinBuy(e.target.value)} inputMode="decimal" className="pk-input" />
          </Field>
          <Field label={`Max. buy-in (${unit})`}>
            <input value={maxBuy} onChange={(e) => setMaxBuy(e.target.value)} inputMode="decimal" className="pk-input" />
          </Field>
        </div>

        <Field label={`Míst u stolu: ${seats}`}>
          <input type="range" min={POKER_MIN_SEATS} max={POKER_MAX_SEATS} value={seats} onChange={(e) => setSeats(Number(e.target.value))} className="w-full accent-gold" />
        </Field>
        <Field label={`Čas na tah: ${secs} s`}>
          <input
            type="range"
            min={POKER_TIMING.decisionMinMs / 1000}
            max={POKER_TIMING.decisionMaxMs / 1000}
            step={5}
            value={secs}
            onChange={(e) => setSecs(Number(e.target.value))}
            className="w-full accent-gold"
          />
        </Field>

        <p className="text-xs text-muted">Bez ante a bez rake. Blindy jdou změnit jen tak, že místnost zavřeš a založíš novou.</p>
        {error && <p className="text-sm font-semibold text-red-hi">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-ghost h-10 rounded-lg px-4 text-sm">
            Zrušit
          </button>
          <button disabled={busy} className="btn-gold h-10 rounded-lg px-5 text-sm">
            Založit místnost
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Field({ label, group, children }: { label: string; group?: boolean; children: React.ReactNode }) {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className="block" role={group ? 'group' : undefined} aria-label={group ? label : undefined}>
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-muted">{label}</span>
      {children}
    </Tag>
  );
}
