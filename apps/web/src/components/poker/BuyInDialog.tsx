'use client';

import { useState } from 'react';
import { currencyName, formatMartin, money, parseMartin, toInput, type PokerCurrency } from '@martinbet/shared';
import { useBalanceIn, usePoker } from '@/lib/game/poker';
import { Dialog } from '@/components/ui/Dialog';
import { Money } from '@/components/ui/Coin';

/**
 * Buy-in (sitting down) or top-up: an amount between `min` and `max` (both capped by the balance).
 * `onConfirm` resolves true when the server accepted it.
 */
export function BuyInDialog({
  title,
  min,
  max,
  currency,
  note,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  min: number;
  max: number;
  currency: PokerCurrency;
  note?: React.ReactNode;
  confirmLabel: string;
  onConfirm: (amount: number) => Promise<boolean>;
  onClose: () => void;
}) {
  const balance = useBalanceIn(currency);
  const busy = usePoker((s) => s.busy);
  const top = Math.min(max, balance);
  const enough = balance >= min && top >= min;
  const [input, setInput] = useState(() => toInput(Math.max(min, Math.min(top, max))));
  const amount = parseMartin(input);
  const valid = amount !== null && amount >= min && amount <= top;
  const fill = top > min && amount !== null ? Math.round(((Math.min(top, Math.max(min, amount)) - min) / (top - min)) * 100) : 100;

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-lg border border-line bg-bg px-3 py-2 text-sm">
          <span className="font-semibold text-muted">Tvůj zůstatek</span>
          <Money cents={balance} currency={currency} className="font-extrabold" />
        </div>

        {enough ? (
          <>
            <div>
              <div className="mb-2 flex items-end justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">Částka</span>
                <span className="text-xs font-semibold text-dim">
                  {formatMartin(min)} – {formatMartin(top)} {currency === 'czk' ? 'Kč' : ''}
                </span>
              </div>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                inputMode="decimal"
                autoFocus
                aria-label="Částka"
                className="pk-input text-lg font-extrabold tabular-nums"
              />
              {top > min && (
                <input
                  type="range"
                  min={min}
                  max={top}
                  step={1}
                  value={amount !== null ? Math.min(top, Math.max(min, amount)) : min}
                  onChange={(e) => setInput(toInput(Number(e.target.value)))}
                  className="pk-range mt-3 w-full"
                  style={{ '--pk-fill': `${fill}%` } as React.CSSProperties}
                  aria-label="Posuvník částky"
                />
              )}
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {[
                  ['Min', min],
                  ['Polovina', Math.round((min + top) / 2)],
                  ['Max', top],
                ].map(([label, v]) => (
                  <button key={label} type="button" onClick={() => setInput(toInput(v as number))} className="btn-ghost h-8 rounded-md text-xs">
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {note && <p className="text-xs text-muted">{note}</p>}
          </>
        ) : (
          <p className="rounded-lg border border-red/40 bg-red/10 p-3 text-sm font-semibold text-red-hi">
            Na to nemáš dost {currencyName(currency)} – potřebuješ aspoň {money(min, currency)}.
            {currency === 'czk' && ' Kč ti může přidat jen admin.'}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="btn-ghost h-10 rounded-lg px-4 text-sm">
            Zrušit
          </button>
          <button
            disabled={!enough || !valid || busy}
            onClick={async () => {
              if (valid && (await onConfirm(amount))) onClose();
            }}
            className={currency === 'czk' ? 'btn-silver h-10 rounded-lg px-5 text-sm' : 'btn-gold h-10 rounded-lg px-5 text-sm'}
          >
            {confirmLabel} {valid ? money(amount, currency) : ''}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
