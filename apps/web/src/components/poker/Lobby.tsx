'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { Eye, Plus, Trash2, Users } from 'lucide-react';
import { formatMartinShort, type PokerRoom } from '@martinbet/shared';
import { closeRoom, joinPokerLobby, usePoker } from '@/lib/game/poker';
import { useGame } from '@/lib/game/store';
import { play } from '@/lib/sound';
import { Avatar } from '@/components/ui/Avatar';
import { Dialog } from '@/components/ui/Dialog';
import { CurrencyBadge } from './CurrencyBadge';
import { CreateRoomDialog } from './CreateRoomDialog';
import { seatSpot } from './layout';

/** The poker lobby: every room as a box with a small live table. */
export function Lobby({ preview }: { preview?: boolean }) {
  const rooms = usePoker((s) => s.rooms);
  const isAdmin = useGame((s) => s.me?.role === 'admin');
  const [creating, setCreating] = useState(false);
  const [closing, setClosing] = useState<PokerRoom | null>(null);

  useEffect(() => (preview ? undefined : joinPokerLobby()), [preview]);

  const list = rooms ?? [];
  const n = list.length;

  return (
    <div className="flex min-h-[calc(100dvh-8.5rem)] flex-col gap-4 sm:min-h-[calc(100dvh-10rem)]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Poker</h1>
          <p className="mt-1 text-sm text-muted">Texas Hold&apos;em No-Limit – hraješ proti kámošům, ne proti kasínu.</p>
        </div>
        {isAdmin && (
          <button
            onClick={() => {
              play('ui');
              setCreating(true);
            }}
            className="btn-gold flex h-10 items-center gap-2 rounded-lg px-4 text-sm"
          >
            <Plus className="size-4" /> Nová místnost
          </button>
        )}
      </div>

      {rooms === null && <div className="card flex-1 animate-pulse" />}

      {rooms !== null && n === 0 && (
        <div className="card grid flex-1 place-items-center p-8 text-center">
          <div>
            <div className="mx-auto mb-4 grid size-16 place-items-center rounded-full border border-line bg-bg text-3xl">♠</div>
            <p className="text-lg font-bold">Zatím tu není žádná místnost</p>
            <p className="mt-1 text-sm text-muted">{isAdmin ? 'Založ první místnost tlačítkem nahoře.' : 'Místnosti zakládá admin – napiš Martinovi.'}</p>
          </div>
        </div>
      )}

      {n > 0 && (
        <div
          className={clsx(
            'grid flex-1 gap-4',
            n === 2 && 'md:grid-cols-2',
            n >= 3 && 'md:grid-cols-2 xl:grid-cols-3',
          )}
        >
          {list.map((r) => (
            <RoomCard key={r.id} room={r} size={n === 1 ? 'hero' : n <= 3 ? 'big' : 'small'} isAdmin={isAdmin} onClose={() => setClosing(r)} />
          ))}
        </div>
      )}

      {creating && <CreateRoomDialog onClose={() => setCreating(false)} />}
      {closing && (
        <Dialog title="Zavřít místnost?" onClose={() => setClosing(null)}>
          <p className="text-sm text-muted">
            <span className="font-bold text-fg">{closing.config.name}</span> – rozehraná hra se dohraje, všem se žetony vrátí na účet a místnost zmizí.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setClosing(null)} className="btn-ghost h-10 rounded-lg px-4 text-sm">
              Nechat
            </button>
            <button
              onClick={async () => {
                if (await closeRoom(closing.id)) setClosing(null);
              }}
              className="h-10 rounded-lg bg-red px-4 text-sm font-bold text-white hover:bg-red-hi"
            >
              Zavřít místnost
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function RoomCard({ room, size, isAdmin, onClose }: { room: PokerRoom; size: 'hero' | 'big' | 'small'; isAdmin: boolean; onClose: () => void }) {
  const c = room.config;
  const seated = room.seats.filter(Boolean).length;
  const czk = c.currency === 'czk';
  const unit = czk ? ' Kč' : '';
  return (
    <div className={clsx('card group relative flex flex-col overflow-hidden transition-colors hover:border-black-hi', size === 'small' ? 'min-h-72' : 'min-h-80')}>
      <Link href={`/poker/${room.id}`} onClick={() => play('ui')} className="absolute inset-0 z-10" aria-label={`Otevřít místnost ${c.name}`} />

      <div className="flex items-start gap-3 p-4 sm:p-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={clsx('truncate font-extrabold', size === 'hero' ? 'text-2xl' : 'text-lg')}>{c.name}</h2>
            <CurrencyBadge currency={c.currency} />
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-muted">
            <span className={clsx('size-2 rounded-full', room.closing ? 'bg-red' : room.playing ? 'bg-green' : 'bg-gold')} />
            {room.closing ? 'Zavírá se' : room.playing ? 'Hraje se' : seated >= 2 ? 'Za chvíli se hraje' : 'Čeká na hráče'}
          </p>
        </div>
        {size === 'hero' && (
          <span className="hidden h-9 items-center rounded-lg border border-gold/30 bg-gold/10 px-3 text-xs font-bold text-gold-hi transition-colors group-hover:bg-gold group-hover:text-on-gold sm:flex">
            Otevřít stůl
          </span>
        )}
        {isAdmin && (
          <button
            onClick={onClose}
            className="relative z-20 grid size-9 place-items-center rounded-lg text-dim hover:bg-raised hover:text-red-hi"
            aria-label="Zavřít místnost"
            title="Zavřít místnost"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center px-6 pb-2 sm:px-10">
        <MiniTable room={room} hero={size === 'hero'} />
      </div>

      <dl className={clsx('grid grid-cols-2 gap-px border-t border-line bg-line text-sm', size === 'hero' && 'sm:grid-cols-4')}>
        <Stat label="Blindy" value={`${formatMartinShort(c.smallBlind)} / ${formatMartinShort(c.bigBlind)}${unit}`} czk={czk} />
        <Stat label="Buy-in" value={`${formatMartinShort(c.minBuyIn)} – ${formatMartinShort(c.maxBuyIn)}${unit}`} czk={czk} />
        <Stat
          label="Hráči"
          value={
            <span className="inline-flex items-center gap-1">
              <Users className="size-3.5 text-dim" /> {seated} / {c.seats}
            </span>
          }
        />
        <Stat
          label="Kouká se"
          value={
            <span className="inline-flex items-center gap-1">
              <Eye className="size-3.5 text-dim" /> {room.watching}
            </span>
          }
        />
      </dl>
    </div>
  );
}

function Stat({ label, value, czk }: { label: string; value: React.ReactNode; czk?: boolean }) {
  return (
    <div className="bg-card px-4 py-2.5">
      <dt className="text-[10px] font-bold uppercase tracking-wide text-dim">{label}</dt>
      <dd className={clsx('truncate font-bold tabular-nums', czk && 'text-silver')}>{value}</dd>
    </div>
  );
}

/** A small top view of the table with the seated players. */
function MiniTable({ room, hero }: { room: PokerRoom; hero: boolean }) {
  const n = room.config.seats;
  return (
    <div className={clsx('relative w-full', hero ? 'max-w-3xl' : 'max-w-md')} style={{ aspectRatio: hero ? '2.1 / 1' : '1.7 / 1' }}>
      <div className="pk-rail absolute inset-[10%] rounded-[999px]">
        <div className="pk-felt absolute inset-[5%] grid place-items-center rounded-[999px]">
          <span className="select-none text-sm font-extrabold italic tracking-tight text-white/10 sm:text-xl">MartinBet</span>
        </div>
      </div>
      {room.seats.map((u, i) => {
        const p = seatSpot(i, n, 0.92);
        return (
          <div key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
            {u ? (
              <div className="flex flex-col items-center gap-0.5">
                <Avatar src={u.avatar} name={u.name} className={clsx('ring-2 ring-panel', hero ? 'size-11' : 'size-9')} />
                {hero && <span className="max-w-20 truncate rounded bg-bg/80 px-1.5 text-[11px] font-bold">{u.name}</span>}
              </div>
            ) : (
              <span className={clsx('block rounded-full border border-dashed border-line bg-bg/60', hero ? 'size-11' : 'size-9')} />
            )}
          </div>
        );
      })}
    </div>
  );
}
