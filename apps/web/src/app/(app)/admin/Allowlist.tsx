'use client';

import { useCallback, useEffect, useState } from 'react';
import { Shield, Trash2, UserPlus } from 'lucide-react';
import type { AllowlistEntry } from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';

export function Allowlist() {
  const status = useGame((s) => s.status);
  const pushToast = useGame((s) => s.pushToast);
  const [items, setItems] = useState<AllowlistEntry[]>([]);
  const [discordId, setDiscordId] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (event: 'admin:allowlist' | 'admin:allowlist:add' | 'admin:allowlist:remove', payload?: unknown) => {
      setBusy(true);
      try {
        const list = payload === undefined ? await request<AllowlistEntry[]>(event) : await request<AllowlistEntry[]>(event, payload);
        setItems(list);
        return true;
      } catch (e) {
        pushToast({ kind: 'error', text: (e as Error).message });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [pushToast],
  );

  useEffect(() => {
    if (status === 'online') void run('admin:allowlist');
  }, [status, run]);

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-lg font-bold">Automaticky povolení</h2>
        <p className="mt-1 text-sm text-muted">Tyto Discord účty se po prvním přihlášení dostanou rovnou dovnitř, bez schvalování.</p>
      </div>
      <form
        className="flex flex-col gap-2 border-b border-line px-5 py-4 sm:flex-row"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run('admin:allowlist:add', { discordId, note: note || undefined })) {
            setDiscordId('');
            setNote('');
          }
        }}
      >
        <input
          value={discordId}
          onChange={(e) => setDiscordId(e.target.value.replace(/\D/g, ''))}
          inputMode="numeric"
          placeholder="Discord ID"
          className="h-10 flex-1 rounded-lg border border-line bg-bg px-3 font-mono text-sm outline-none focus:border-gold/60"
        />
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Jméno (nepovinné)"
          className="h-10 flex-1 rounded-lg border border-line bg-bg px-3 text-sm outline-none focus:border-gold/60"
        />
        <button disabled={busy || !discordId} className="btn-gold flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm">
          <UserPlus className="size-4" /> Přidat
        </button>
      </form>
      <ul className="divide-y divide-line">
        {items.map((it) => (
          <li key={it.discordId} className="flex items-center gap-3 px-5 py-3 text-sm">
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 font-semibold">
                {it.note ?? 'Bez jména'}
                {it.role === 'admin' && <Shield className="size-4 text-gold" aria-label="Admin" />}
              </span>
              <span className="font-mono text-xs text-dim">{it.discordId}</span>
            </span>
            <button
              onClick={() => run('admin:allowlist:remove', { discordId: it.discordId })}
              disabled={busy}
              className="grid size-9 place-items-center rounded-lg text-muted hover:bg-raised hover:text-red-hi"
              aria-label={`Odebrat ${it.note ?? it.discordId}`}
            >
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
