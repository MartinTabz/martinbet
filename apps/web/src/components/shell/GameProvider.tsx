'use client';

import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import { Trophy, Info, AlertTriangle, X } from 'lucide-react';
import { getSocket } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';
import { initSound, play } from '@/lib/sound';

export function GameProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    initSound();
    const s = getSocket();
    if (!s.connected) s.connect();
  }, []);
  return (
    <>
      {children}
      <Toasts />
    </>
  );
}

function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const drop = useGame((s) => s.dropToast);
  const lastId = useRef(0);
  useEffect(() => {
    const t = toasts.at(-1);
    if (!t || t.id <= lastId.current) return;
    lastId.current = t.id;
    if (t.kind === 'error') play('error');
    else if (t.kind === 'info') play('ui');
  }, [toasts]);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:items-end sm:pr-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={clsx(
            'pointer-events-auto flex w-full max-w-sm animate-pop items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold shadow-2xl',
            t.kind === 'win' && 'border-gold/40 bg-[#2a2210] text-gold-hi',
            t.kind === 'info' && 'border-line bg-raised text-fg',
            t.kind === 'error' && 'border-red/40 bg-[#2a1314] text-red-hi',
          )}
        >
          {t.kind === 'win' ? <Trophy className="size-5" /> : t.kind === 'info' ? <Info className="size-5" /> : <AlertTriangle className="size-5" />}
          <span className="flex-1">{t.text}</span>
          <button onClick={() => drop(t.id)} className="text-muted hover:text-fg" aria-label="Zavřít">
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
