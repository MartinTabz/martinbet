'use client';

import { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { Check, Ban, RotateCcw, Shield, ShieldOff, RefreshCw } from 'lucide-react';
import { parseMartin, type AdminUser, type UserRole, type UserStatus } from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';
import { Amount, Money } from '@/components/ui/Coin';
import { Avatar } from '@/components/ui/Avatar';

const STATUS: Record<UserStatus, { label: string; cls: string }> = {
  pending: { label: 'Čeká', cls: 'border-gold/40 bg-gold/10 text-gold-hi' },
  active: { label: 'Aktivní', cls: 'border-green/40 bg-green/10 text-green-hi' },
  banned: { label: 'Blokovaný', cls: 'border-red/40 bg-red/10 text-red-hi' },
};

export function Admin({ selfId }: { selfId: string }) {
  const status = useGame((s) => s.status);
  const pushToast = useGame((s) => s.pushToast);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => request<AdminUser[]>('admin:users').then(setUsers, (e) => pushToast({ kind: 'error', text: e.message })), [pushToast]);

  useEffect(() => {
    if (status === 'online') void load();
  }, [status, load]);

  async function update(userId: string, patch: { status?: UserStatus; role?: UserRole; grant?: number; grantCzk?: number }) {
    setBusy(userId);
    try {
      const u = await request<AdminUser>('admin:update', { userId, ...patch });
      setUsers((list) => list.map((x) => (x.id === u.id ? u : x)));
      return true;
    } catch (e) {
      pushToast({ kind: 'error', text: (e as Error).message });
      return false;
    } finally {
      setBusy(null);
    }
  }

  const pending = users.filter((u) => u.status === 'pending').length;

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="text-lg font-bold">
          Uživatelé <span className="text-muted">({users.length})</span>
          {pending > 0 && <span className="ml-2 rounded-md bg-gold px-2 py-0.5 text-xs font-extrabold text-on-gold">{pending} čeká</span>}
        </h2>
        <button onClick={() => void load()} className="btn-ghost grid size-9 place-items-center rounded-lg" aria-label="Obnovit">
          <RefreshCw className="size-4" />
        </button>
      </div>
      <ul className="divide-y divide-line">
        {users.map((u) => (
          <UserRow key={u.id} u={u} self={u.id === selfId} busy={busy === u.id} onUpdate={(p) => update(u.id, p)} />
        ))}
      </ul>
    </div>
  );
}

function UserRow({ u, self, busy, onUpdate }: { u: AdminUser; self: boolean; busy: boolean; onUpdate: (p: { status?: UserStatus; role?: UserRole; grant?: number; grantCzk?: number }) => Promise<boolean> }) {
  const s = STATUS[u.status];
  return (
    <li className={clsx('flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center', busy && 'opacity-60')}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="relative">
          <Avatar src={u.avatar} name={u.name} className="size-10" />
          {u.online && <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-card bg-green" />}
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-2 truncate font-bold">
            {u.name}
            {u.role === 'admin' && <Shield className="size-4 text-gold" aria-label="Admin" />}
          </p>
          <p className="truncate text-xs text-dim">
            Discord {u.discordId ?? '?'} · od {new Date(u.createdAt).toLocaleDateString('cs-CZ')}
          </p>
        </div>
        <span className={clsx('ml-auto rounded-md border px-2 py-0.5 text-xs font-bold lg:ml-3', s.cls)}>{s.label}</span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:gap-4">
        <Grant label="Martinů" busy={busy} onGrant={(c) => onUpdate({ grant: c })}>
          <Amount cents={u.balance} className="font-bold" />
        </Grant>
        <Grant label="Kč" busy={busy} silver onGrant={(c) => onUpdate({ grantCzk: c })}>
          <Money cents={u.balanceCzk ?? 0} currency="czk" className="font-bold" />
        </Grant>
      </div>

      <div className="flex flex-wrap gap-1.5 lg:w-64 lg:justify-end">
        {u.status !== 'active' && (
          <button onClick={() => onUpdate({ status: 'active' })} disabled={busy} className="btn-gold flex h-9 items-center gap-1.5 rounded-md px-3 text-sm">
            {u.status === 'banned' ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
            {u.status === 'banned' ? 'Odblokovat' : 'Schválit'}
          </button>
        )}
        {!self && u.status !== 'banned' && (
          <button onClick={() => onUpdate({ status: 'banned' })} disabled={busy} className="btn-ghost flex h-9 items-center gap-1.5 rounded-md px-3 text-sm">
            <Ban className="size-4" /> Blokovat
          </button>
        )}
        {!self && u.status === 'active' && (
          <button
            onClick={() => onUpdate({ role: u.role === 'admin' ? 'player' : 'admin' })}
            disabled={busy}
            className="btn-ghost flex h-9 items-center gap-1.5 rounded-md px-3 text-sm"
            title={u.role === 'admin' ? 'Odebrat admina' : 'Udělat adminem'}
          >
            {u.role === 'admin' ? <ShieldOff className="size-4" /> : <Shield className="size-4" />}
          </button>
        )}
      </div>
    </li>
  );
}

/** Balance with +/− for one currency. */
function Grant({ label, busy, silver, onGrant, children }: { label: string; busy: boolean; silver?: boolean; onGrant: (cents: number) => Promise<boolean>; children: React.ReactNode }) {
  const [grant, setGrant] = useState('');
  async function submit(sign: 1 | -1) {
    const c = parseMartin(grant);
    if (!c) return;
    if (await onGrant(sign * c)) setGrant('');
  }
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-32 shrink-0">{children}</span>
      <input
        value={grant}
        onChange={(e) => setGrant(e.target.value)}
        placeholder={label}
        inputMode="decimal"
        aria-label={`Přidat nebo odebrat ${label}`}
        className={clsx('h-9 w-20 rounded-md border border-line bg-bg px-2 text-sm font-semibold outline-none', silver ? 'focus:border-silver/60' : 'focus:border-gold/60')}
      />
      <button onClick={() => submit(1)} disabled={busy || !grant} className="btn-ghost h-9 rounded-md px-2.5 text-sm text-green-hi">+</button>
      <button onClick={() => submit(-1)} disabled={busy || !grant} className="btn-ghost h-9 rounded-md px-2.5 text-sm text-red-hi">−</button>
    </div>
  );
}
