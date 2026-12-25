'use client';

import { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { Check, Lock, Loader2, ShieldAlert } from 'lucide-react';
import { DEPOSIT_LIMIT_PER_HOUR, DEPOSIT_PRESETS, MIN_BET, martins, parseMartin, type DepositLimit } from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { play } from '@/lib/sound';
import { serverNow, setBalance, useGame } from '@/lib/game/store';
import { Amount, Coin } from '@/components/ui/Coin';
import { Logo } from '@/components/ui/Logo';

type Step = 'amount' | 'pay' | 'processing' | 'done';

export function Deposit() {
  const me = useGame((s) => s.me);
  const status = useGame((s) => s.status);
  const [limit, setLimit] = useState<DepositLimit | null>(null);
  const [input, setInput] = useState('1000');
  const [step, setStep] = useState<Step>('amount');
  const [error, setError] = useState<string | null>(null);

  /** How many times in a row the limit could not be loaded. */
  const [misses, setMisses] = useState(0);

  const loadLimit = useCallback(
    () =>
      request<DepositLimit>('deposit:limit').then(
        (l) => {
          setLimit(l);
          setMisses(0);
        },
        () => setMisses((n) => n + 1),
      ),
    [],
  );
  useEffect(() => {
    if (status === 'online') void loadLimit();
  }, [status, loadLimit]);
  useEffect(() => {
    if (misses === 0 || status !== 'online') return;
    const timer = setTimeout(() => void loadLimit(), Math.min(30_000, misses * 5000));
    return () => clearTimeout(timer);
  }, [misses, status, loadLimit]);
  // Load it again when the next part of the limit is free.
  useEffect(() => {
    if (!limit?.nextAt) return;
    const timer = setTimeout(() => void loadLimit(), Math.max(1000, Date.parse(limit.nextAt) - serverNow()) + 1000);
    return () => clearTimeout(timer);
  }, [limit, loadLimit]);

  const amount = parseMartin(input);
  const remaining = limit?.remaining ?? DEPOSIT_LIMIT_PER_HOUR;
  const valid = amount !== null && amount >= MIN_BET && amount <= remaining;

  async function pay() {
    if (!valid || amount === null) return;
    setStep('processing');
    setError(null);
    play('card');
    // A little suspense, like a real gateway.
    await new Promise((r) => setTimeout(r, 1400));
    try {
      const res = await request<{ balance: number; limit: DepositLimit }>('deposit', { amount });
      setBalance(res.balance);
      setLimit(res.limit);
      setStep('done');
      play('deposit');
    } catch (e) {
      setError((e as Error).message);
      setStep('pay');
      void loadLimit();
    }
  }

  const nextAt = limit?.nextAt ? new Date(limit.nextAt).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }) : null;

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <div className="card p-5 sm:p-6">
        {step === 'amount' && (
          <>
            <h2 className="text-lg font-bold">Kolik Martinů chceš?</h2>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {DEPOSIT_PRESETS.map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    setInput(String(c / 100));
                    play('click');
                  }}
                  className={clsx(
                    'rounded-lg border px-3 py-3 text-sm font-bold transition',
                    amount === c ? 'border-gold/60 bg-gold/10 text-gold-hi' : 'border-line bg-raised hover:border-black-hi',
                    c > remaining && 'pointer-events-none opacity-40',
                  )}
                >
                  <Amount cents={c} className="justify-center" />
                </button>
              ))}
            </div>
            <label className="mt-4 flex h-12 items-center gap-2 rounded-lg border border-line bg-bg px-3 focus-within:border-gold/60">
              <Coin className="size-5" />
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                inputMode="decimal"
                aria-label="Vlastní částka"
                className="w-full bg-transparent text-lg font-bold tabular-nums outline-none"
              />
              <span className="text-sm font-semibold text-muted">Martinů</span>
            </label>
            {amount !== null && amount > remaining && (
              <p className="mt-2 text-sm font-semibold text-red-hi">Tuto hodinu můžeš vložit ještě nejvýš {martins(remaining)}.</p>
            )}
            <button onClick={() => { play('ui'); setStep('pay'); }} disabled={!valid} className="btn-gold mt-5 h-12 w-full rounded-lg">
              Pokračovat k platbě
            </button>
          </>
        )}

        {(step === 'pay' || step === 'processing') && amount !== null && (
          <>
            <button onClick={() => setStep('amount')} disabled={step === 'processing'} className="text-sm font-semibold text-muted hover:text-fg">
              ← Změnit částku
            </button>
            <div className="mx-auto mt-4 max-w-sm">
              <FakeCard name={me?.name ?? ''} />
              <div className="mt-5 flex items-center justify-between text-sm">
                <span className="text-muted">K zaplacení</span>
                <Amount cents={amount} className="text-lg font-extrabold" coinClass="size-5" />
              </div>
              {error && <p className="mt-3 text-sm font-semibold text-red-hi">{error}</p>}
              {step === 'pay' && amount > remaining && (
                <p className="mt-2 text-sm font-semibold text-red-hi">Tuto hodinu můžeš vložit ještě nejvýš {martins(remaining)}.</p>
              )}
              <button onClick={pay} disabled={step === 'processing' || !valid} className="btn-gold mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-lg">
                {step === 'processing' ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Zpracovávám platbu…
                  </>
                ) : (
                  <>
                    <Lock className="size-4" /> Zaplatit
                  </>
                )}
              </button>
              <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-dim">
                <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                Tohle je fiktivní platební brána. Nic se neplatí a nezadávají se žádné skutečné údaje o kartě.
              </p>
            </div>
          </>
        )}

        {step === 'done' && amount !== null && (
          <div className="py-8 text-center">
            <div className="mx-auto grid size-16 animate-pop place-items-center rounded-full bg-green/15 text-green-hi">
              <Check className="size-8" strokeWidth={3} />
            </div>
            <h2 className="mt-4 text-xl font-bold">Platba proběhla</h2>
            <p className="mt-1 text-muted">Připsali jsme ti {martins(amount)}.</p>
            <div className="mt-6 flex justify-center gap-2">
              <a href="/" className="btn-gold rounded-lg px-5 py-2.5 text-sm">Jdu hrát</a>
              <button onClick={() => setStep('amount')} className="btn-ghost rounded-lg px-5 py-2.5 text-sm">Další vklad</button>
            </div>
          </div>
        )}
      </div>

      <aside className="card h-fit space-y-4 p-5">
        <h3 className="text-sm font-bold uppercase tracking-wide text-muted">Hodinový limit</h3>
        <div>
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-muted">Zbývá</span>
            <Amount cents={remaining} className="font-bold" />
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg">
            <div className="h-full rounded-full bg-gradient-to-r from-gold-lo to-gold-hi" style={{ width: `${(remaining / DEPOSIT_LIMIT_PER_HOUR) * 100}%` }} />
          </div>
          <p className="mt-2 text-xs text-dim">
            Za posledních 60 minut lze vložit nejvýš {martins(DEPOSIT_LIMIT_PER_HOUR)}.
            {nextAt && remaining < DEPOSIT_LIMIT_PER_HOUR && ` Další část limitu se uvolní v ${nextAt}.`}
          </p>
        </div>
      </aside>
    </div>
  );
}

function FakeCard({ name }: { name: string }) {
  return (
    <div className="relative aspect-[1.586] overflow-hidden rounded-2xl border border-gold/30 bg-[linear-gradient(135deg,#2c2d33,#16171a_60%,#2a2210)] p-5 shadow-2xl">
      <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-gold/15 blur-2xl" />
      <div className="flex items-start justify-between">
        <Logo className="h-8" />
        <span className="rounded bg-gold/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-gold">Fiktivní</span>
      </div>
      <div className="mt-5 h-8 w-11 rounded-md bg-gradient-to-br from-gold-hi to-gold-lo opacity-90" />
      <p className="mt-4 font-mono text-lg tracking-[0.18em] text-fg/90">4242 4242 4242 4242</p>
      <div className="mt-3 flex justify-between text-[11px] font-semibold uppercase tracking-wide text-muted">
        <span className="truncate">{name || 'Hráč'}</span>
        <span>12/99</span>
      </div>
    </div>
  );
}
