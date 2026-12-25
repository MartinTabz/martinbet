'use client';

import { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { Ban, Check, Minus, Pencil, Plus, RefreshCw, RotateCcw, Search, Shield, ShieldMinus, ShieldPlus } from 'lucide-react';
import { parseMartin, type AdminUser, type Currency, type UserRole, type UserStatus } from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';
import { Money } from '@/components/ui/Coin';
import { Dialog } from '@/components/ui/Dialog';
import { Avatar } from '@/components/ui/Avatar';

const STATUS: Record<UserStatus, { label: string; cls: string; dot: string }> = {
  pending: { label: 'Čeká', cls: 'border-gold/35 bg-gold/10 text-gold-hi', dot: 'bg-gold' },
  active: { label: 'Aktivní', cls: 'border-green/30 bg-green/10 text-green-hi', dot: 'bg-green' },
  banned: { label: 'Blokovaný', cls: 'border-red/35 bg-red/10 text-red-hi', dot: 'bg-red' },
};

/** `preview` = fixed users for /dev-preview/admin (no server). */
export function Admin({ selfId, preview }: { selfId: string; preview?: AdminUser[] }) {
  const status = useGame((s) => s.status);
  const pushToast = useGame((s) => s.pushToast);
  const [users, setUsers] = useState<AdminUser[]>(preview ?? []);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [edit, setEdit] = useState<{ userId: string; currency: Currency } | null>(null);
  const [confirmBan, setConfirmBan] = useState<string | null>(null);

  const load = useCallback(() => request<AdminUser[]>('admin:users').then(setUsers, (e) => pushToast({ kind: 'error', text: e.message })), [pushToast]);

  useEffect(() => {
    if (status === 'online' && !preview) void load();
  }, [status, load, preview]);

  async function update(userId: string, patch: { status?: UserStatus; role?: UserRole; grant?: number; grantCzk?: number }) {
    setBusy(userId);
    try {
      const u = await request<AdminUser>('admin:update', { userId, ...patch });
      setUsers((list) => list.map((x) => (x.id === u.id ? u : x)));
      return true;
    } catch (e) {
      pushToast({ kind: 'error', text: (e as Error).message });
      if (!preview) void load(); // the change may have gone through all the same
      return false;
    } finally {
      setBusy(null);
    }
  }

  const pending = users.filter((u) => u.status === 'pending').length;
  const q = query.trim().toLowerCase();
  const shown = q ? users.filter((u) => u.name.toLowerCase().includes(q) || (u.discordId ?? '').includes(q)) : users;
  const editing = edit ? users.find((u) => u.id === edit.userId) : undefined;
  const blocking = confirmBan ? users.find((u) => u.id === confirmBan) : undefined;

  return (
    <section className="card overflow-hidden" aria-label="Uživatelé">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          Uživatelé <span className="text-sm font-semibold text-muted tabular-nums">{users.length}</span>
          {pending > 0 && <span className="rounded-full bg-gold px-2 py-0.5 text-[11px] font-extrabold text-on-gold">{pending} čeká</span>}
        </h2>
        <div className="ml-auto flex items-center gap-2">
          <label className="relative">
            <span className="sr-only">Hledat uživatele</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-dim" aria-hidden />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Hledat…"
              className="h-9 w-40 rounded-lg border border-line bg-bg pl-8 pr-3 text-sm outline-none placeholder:text-dim focus:border-gold/60 sm:w-56"
            />
          </label>
          <button onClick={() => void load()} className="btn-ghost grid size-9 place-items-center rounded-lg" aria-label="Obnovit" title="Obnovit">
            <RefreshCw className="size-4" />
          </button>
        </div>
      </header>

      {/* column titles (desktop) */}
      <div className={clsx(COLS, 'hidden border-b border-line bg-bg/40 px-5 py-2 text-[11px] font-bold uppercase tracking-wider text-dim xl:grid')}>
        <span>Hráč</span>
        <span>Stav</span>
        <span className="text-right">Martiny</span>
        <span className="text-right">Kč</span>
        <span className="text-right">Akce</span>
      </div>

      <ul className="divide-y divide-line">
        {shown.map((u) => (
          <UserRow
            key={u.id}
            u={u}
            self={u.id === selfId}
            busy={busy === u.id}
            onUpdate={(p) => update(u.id, p)}
            onEdit={(currency) => setEdit({ userId: u.id, currency })}
            onBan={() => setConfirmBan(u.id)}
          />
        ))}
        {shown.length === 0 && <li className="px-5 py-10 text-center text-sm text-muted">{users.length ? 'Nikdo takový tu není.' : 'Načítám uživatele…'}</li>}
      </ul>

      {editing && edit && (
        <BalanceDialog
          user={editing}
          currency={edit.currency}
          busy={busy === editing.id}
          onClose={() => setEdit(null)}
          onSubmit={async (delta) => {
            if (await update(editing.id, edit.currency === 'czk' ? { grantCzk: delta } : { grant: delta })) setEdit(null);
          }}
        />
      )}
      {blocking && (
        <Dialog title={`Zablokovat ${blocking.name}?`} onClose={() => setConfirmBan(null)}>
          <p className="text-sm text-muted">Hráče to hned odpojí a nebude se moct přihlásit, dokud ho neodblokuješ. Zůstatky mu zůstanou.</p>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setConfirmBan(null)} className="btn-ghost h-10 rounded-lg px-4 text-sm">
              Zrušit
            </button>
            <button
              onClick={async () => {
                if (await update(blocking.id, { status: 'banned' })) setConfirmBan(null);
              }}
              className="h-10 rounded-lg border border-red/50 bg-red/20 px-4 text-sm font-bold text-red-hi transition-colors hover:bg-red/30"
            >
              Zablokovat
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

const COLS = 'xl:grid-cols-[minmax(0,1fr)_7.5rem_10rem_10rem_11rem] xl:items-center xl:gap-4';

type Patch = { status?: UserStatus; role?: UserRole; grant?: number; grantCzk?: number };

function UserRow({ u, self, busy, onUpdate, onEdit, onBan }: { u: AdminUser; self: boolean; busy: boolean; onUpdate: (p: Patch) => Promise<boolean>; onEdit: (c: Currency) => void; onBan: () => void }) {
  const s = STATUS[u.status];
  return (
    <li className={clsx(COLS, 'grid grid-cols-2 gap-x-3 gap-y-3 px-4 py-3.5 transition-[opacity,background-color] hover:bg-white/[0.015] sm:px-5 xl:grid', busy && 'pointer-events-none opacity-60')}>
      {/* player */}
      <div className="col-span-2 flex min-w-0 items-center gap-3 xl:col-span-1">
        <div className="relative shrink-0">
          <Avatar src={u.avatar} name={u.name} className="size-10" />
          <span
            className={clsx('absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-card', u.online ? 'bg-green' : 'bg-black-hi')}
            title={u.online ? 'Online' : 'Offline'}
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1.5">
            <span className="truncate font-bold" title={u.name}>
              {u.name}
            </span>
            {u.role === 'admin' && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-gold/35 bg-gold/10 px-1.5 py-px text-[10px] font-extrabold uppercase tracking-wide text-gold-hi">
                <Shield className="size-3" aria-hidden /> Admin
              </span>
            )}
            {self && <span className="shrink-0 rounded-full bg-raised px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-muted">Ty</span>}
          </p>
          <p className="truncate text-xs text-dim" title={u.discordId ? `Discord ID ${u.discordId}` : undefined}>
            od {new Date(u.createdAt).toLocaleDateString('cs-CZ')}
            {u.discordId && <span className="hidden sm:inline"> · Discord {u.discordId}</span>}
          </p>
        </div>
        {/* status on phones */}
        <StatusBadge s={s} className="inline-flex xl:hidden" />
      </div>

      <StatusBadge s={s} className="hidden justify-self-start xl:inline-flex" />

      <Balance label="Martiny" onEdit={() => onEdit('martin')}>
        <Money cents={u.balance} currency="martin" />
      </Balance>
      <Balance label="Kč" silver onEdit={() => onEdit('czk')}>
        <Money cents={u.balanceCzk ?? 0} currency="czk" />
      </Balance>

      {/* actions */}
      <div className="col-span-2 flex flex-wrap items-center justify-end gap-1.5 xl:col-span-1">
        {u.status === 'pending' && (
          <button onClick={() => onUpdate({ status: 'active' })} className="btn-gold flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm">
            <Check className="size-4" aria-hidden /> Schválit
          </button>
        )}
        {u.status === 'banned' && (
          <button onClick={() => onUpdate({ status: 'active' })} className="btn-ghost flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm">
            <RotateCcw className="size-4" aria-hidden /> Odblokovat
          </button>
        )}
        {self ? (
          <span className="text-xs text-dim">To jsi ty</span>
        ) : (
          <>
            {u.status === 'active' && (
              <IconAction
                label={u.role === 'admin' ? 'Odebrat admina' : 'Udělat adminem'}
                onClick={() => onUpdate({ role: u.role === 'admin' ? 'player' : 'admin' })}
                className={u.role === 'admin' ? 'text-gold-hi' : undefined}
              >
                {u.role === 'admin' ? <ShieldMinus className="size-4" /> : <ShieldPlus className="size-4" />}
              </IconAction>
            )}
            {u.status !== 'banned' && (
              <IconAction label="Zablokovat" onClick={onBan} className="hover:border-red/50 hover:bg-red/15 hover:text-red-hi">
                <Ban className="size-4" />
              </IconAction>
            )}
          </>
        )}
      </div>
    </li>
  );
}

function StatusBadge({ s, className }: { s: { label: string; cls: string; dot: string }; className?: string }) {
  return (
    <span className={clsx('shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-bold', s.cls, className)}>
      <span className={clsx('size-1.5 rounded-full', s.dot)} aria-hidden />
      {s.label}
    </span>
  );
}

function IconAction({ label, onClick, className, children }: { label: string; onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={clsx('btn-ghost grid size-8 place-items-center rounded-lg text-muted hover:text-fg', className)}>
      {children}
    </button>
  );
}

/** A balance with its edit button. */
function Balance({ label, silver, onEdit, children }: { label: string; silver?: boolean; onEdit: () => void; children: React.ReactNode }) {
  return (
    <div className="col-span-2 flex min-w-0 items-center justify-between gap-2 rounded-lg border border-line bg-bg/50 px-2.5 py-1.5 sm:col-span-1 xl:justify-end xl:border-0 xl:bg-transparent xl:p-0">
      <span className="text-[11px] font-bold uppercase tracking-wider text-dim xl:hidden">{label}</span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-sm font-bold tabular-nums">{children}</span>
        <button
          onClick={onEdit}
          aria-label={`Upravit ${label}`}
          title={`Upravit ${label}`}
          className={clsx('grid size-7 shrink-0 place-items-center rounded-md text-dim transition-colors hover:bg-raised', silver ? 'hover:text-silver' : 'hover:text-gold')}
        >
          <Pencil className="size-3.5" />
        </button>
      </span>
    </div>
  );
}

const PRESETS = [100, 500, 1_000, 5_000];

/** Add or take away Martins / Kč. */
function BalanceDialog({ user, currency, busy, onClose, onSubmit }: { user: AdminUser; currency: Currency; busy: boolean; onClose: () => void; onSubmit: (delta: number) => Promise<void> }) {
  const [input, setInput] = useState('');
  const czk = currency === 'czk';
  const balance = czk ? (user.balanceCzk ?? 0) : user.balance;
  const amount = parseMartin(input);
  const valid = amount !== null && amount > 0;
  return (
    <Dialog
      title={
        <span className="flex items-center gap-2.5">
          <Avatar src={user.avatar} name={user.name} className="size-8" />
          <span className="min-w-0 truncate">{czk ? 'Kč' : 'Martiny'} · {user.name}</span>
        </span>
      }
      onClose={onClose}
    >
      <div className="flex items-center justify-between rounded-lg border border-line bg-bg/60 px-3 py-2.5 text-sm">
        <span className="text-muted">Zůstatek</span>
        <Money cents={balance} currency={currency} className="font-bold" />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) void onSubmit(amount);
        }}
        className="mt-4 space-y-3"
      >
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-muted">Částka</span>
          <input
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            inputMode="decimal"
            placeholder="0"
            className={clsx('h-11 w-full rounded-lg border border-line bg-bg px-3 text-lg font-extrabold tabular-nums outline-none', czk ? 'focus:border-silver/60' : 'focus:border-gold/60')}
          />
        </label>
        <div className="grid grid-cols-4 gap-1.5">
          {PRESETS.map((p) => (
            <button key={p} type="button" onClick={() => setInput(String(p))} className="btn-ghost h-8 rounded-md text-xs tabular-nums">
              {p.toLocaleString('cs-CZ')}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            disabled={busy || !valid || amount > balance}
            onClick={() => valid && void onSubmit(-amount)}
            title={valid && amount > balance ? 'Víc, než má na účtu' : undefined}
            className="flex h-10 items-center justify-center gap-1.5 rounded-lg border border-red/40 bg-red/10 text-sm font-bold text-red-hi transition-colors hover:bg-red/20 disabled:opacity-40"
          >
            <Minus className="size-4" aria-hidden /> Odebrat
          </button>
          <button type="submit" disabled={busy || !valid} className={clsx('flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm', czk ? 'btn-silver' : 'btn-gold')}>
            <Plus className="size-4" aria-hidden /> Přidat
          </button>
        </div>
      </form>
    </Dialog>
  );
}
