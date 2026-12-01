'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowLeft, Loader2, LogOut, MessageCircle, Pause, Play, Plus, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { formatMartinShort, money, type PokerView } from '@martinbet/shared';
import { joinPokerRoom, sit, sitOut, stand, topUp, useBalanceIn, usePoker } from '@/lib/game/poker';
import { useGame } from '@/lib/game/store';
import { play, useSound } from '@/lib/sound';
import { Logo } from '@/components/ui/Logo';
import { Money } from '@/components/ui/Coin';
import { Dialog } from '@/components/ui/Dialog';
import { CurrencyBadge } from './CurrencyBadge';
import { PokerTable } from './PokerTable';
import { ActionBar } from './ActionBar';
import { BuyInDialog } from './BuyInDialog';
import { RoomChat } from './RoomChat';

type Modal = { kind: 'sit'; seat: number } | { kind: 'topup' } | { kind: 'stand' } | null;

/** A poker room over the whole screen: logo top left, table in the middle, the room's chat on the right. */
export function PokerRoom({ tableId, preview }: { tableId: number; preview?: boolean }) {
  const table = usePoker((s) => s.table);
  const error = usePoker((s) => s.error);
  const status = useGame((s) => s.status);
  const chatCount = usePoker((s) => s.chat.length);
  const [chatOpen, setChatOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const [modal, setModal] = useState<Modal>(null);

  useEffect(() => (preview ? undefined : joinPokerRoom(tableId)), [tableId, preview]);
  useEffect(() => {
    if (chatOpen) setSeen(chatCount);
  }, [chatOpen, chatCount]);
  // The first load counts as read.
  useEffect(() => {
    if (table && seen === 0) setSeen(chatCount);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table !== null]);
  const unread = Math.max(0, chatCount - seen);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-bg">
      <Header table={table} onChat={() => setChatOpen(true)} unread={unread} />

      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          {table?.closing && (
            <div className="shrink-0 border-b border-red/30 bg-red/10 px-4 py-2 text-center text-xs font-bold text-red-hi sm:text-sm">
              Admin místnost zavírá – rozehraná hra se dohraje a žetony se všem vrátí na účet.
            </div>
          )}
          <div className="relative min-h-0 flex-1">
            {table ? (
              <PokerTable table={table} onSit={(seat) => setModal({ kind: 'sit', seat })} />
            ) : (
              <div className="grid size-full place-items-center p-6 text-center">
                {error ? (
                  <div>
                    <p className="text-lg font-bold">{error}</p>
                    <Link href="/poker" className="btn-gold mt-4 inline-flex h-10 items-center rounded-lg px-4 text-sm">
                      Zpět do lobby
                    </Link>
                  </div>
                ) : (
                  <p className="flex items-center gap-2 text-sm font-semibold text-muted">
                    <Loader2 className="size-4 animate-spin" /> {status === 'offline' ? 'Odpojeno, zkouším to znovu…' : 'Připojuji ke stolu…'}
                  </p>
                )}
              </div>
            )}
          </div>
          {table && <Controls table={table} onModal={setModal} />}
        </main>

        <aside className="hidden w-80 shrink-0 border-l border-line bg-panel lg:flex xl:w-[340px]">
          <RoomChat />
        </aside>
      </div>

      {/* chat drawer on small screens */}
      <div className={clsx('fixed inset-0 z-40 lg:hidden', !chatOpen && 'pointer-events-none')}>
        <div className={clsx('absolute inset-0 bg-black/60 transition-opacity', chatOpen ? 'opacity-100' : 'opacity-0')} onClick={() => setChatOpen(false)} />
        <aside
          className={clsx(
            'absolute inset-y-0 right-0 flex w-[22rem] max-w-[90vw] border-l border-line bg-panel transition-transform',
            chatOpen ? 'translate-x-0' : 'translate-x-full',
          )}
        >
          <RoomChat onClose={() => setChatOpen(false)} />
        </aside>
      </div>

      {table && modal?.kind === 'sit' && (
        <BuyInDialog
          title={`Přisednout · místo ${modal.seat + 1}`}
          min={table.config.minBuyIn}
          max={table.config.maxBuyIn}
          currency={table.config.currency}
          confirmLabel="Sednout si za"
          note="Žetony se ti po odchodu od stolu vrátí na účet. Karty dostaneš od další hry."
          onConfirm={(amount) => sit(modal.seat, amount)}
          onClose={() => setModal(null)}
        />
      )}
      {table && modal?.kind === 'topup' && <TopUp table={table} onClose={() => setModal(null)} />}
      {table && modal?.kind === 'stand' && (
        <Dialog title="Vstát od stolu?" onClose={() => setModal(null)}>
          <StandText table={table} />
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setModal(null)} className="btn-ghost h-10 rounded-lg px-4 text-sm">
              Zůstat
            </button>
            <button
              onClick={() => {
                void stand();
                setModal(null);
              }}
              className="btn-gold h-10 rounded-lg px-4 text-sm"
            >
              Vstát
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Header({ table, onChat, unread }: { table: PokerView | null; onChat: () => void; unread: number }) {
  const currency = table?.config.currency;
  const balance = useBalanceIn(currency);
  const ready = useGame((s) => s.me !== null);
  const muted = useSound((s) => s.muted);
  const setMuted = useSound((s) => s.setMuted);
  const c = table?.config;
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel/90 px-2 sm:h-14 sm:gap-3 sm:px-4">
      <Link href="/poker" onClick={() => play('ui')} className="flex shrink-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-muted hover:bg-raised hover:text-fg" aria-label="Zpět do lobby">
        <ArrowLeft className="size-4" />
        <Logo className="h-4! sm:h-5!" />
      </Link>
      <span className="hidden h-6 w-px bg-line sm:block" />
      {c ? (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <h1 className="truncate text-sm font-extrabold sm:text-base">{c.name}</h1>
          <span className="hidden shrink-0 sm:block">
            <CurrencyBadge currency={c.currency} />
          </span>
          <span className="hidden whitespace-nowrap text-xs font-semibold text-muted md:inline">
            Blindy {formatMartinShort(c.smallBlind)} / {formatMartinShort(c.bigBlind)}
            {c.currency === 'czk' ? ' Kč' : ''} · {c.seats} míst · {c.decisionMs / 1000} s na tah
          </span>
        </div>
      ) : (
        <div className="flex-1" />
      )}
      {currency && (
        <span className={clsx('flex h-8 items-center rounded-lg border bg-bg px-2 text-xs font-bold sm:h-9 sm:px-3 sm:text-sm', currency === 'czk' ? 'border-silver/25' : 'border-line')}>
          {ready ? <Money cents={balance} currency={currency} /> : <span className="h-4 w-16 animate-pulse rounded bg-raised" />}
        </span>
      )}
      <button
        onClick={() => {
          setMuted(!muted);
          if (muted) setTimeout(() => play('ui'), 0);
        }}
        className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg sm:size-9"
        aria-label={muted ? 'Zapnout zvuk' : 'Vypnout zvuk'}
      >
        {muted ? <VolumeX className="size-4 sm:size-5" /> : <Volume2 className="size-4 sm:size-5" />}
      </button>
      <button onClick={onChat} className="relative grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg sm:size-9 lg:hidden" aria-label="Chat">
        <MessageCircle className="size-4 sm:size-5" />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-gold px-1 text-[9px] font-black text-on-gold">{unread > 9 ? '9+' : unread}</span>}
      </button>
    </header>
  );
}

const running = (t: PokerView) => t.phase !== 'waiting' && t.phase !== 'showdown';

/** Bottom bar: the action buttons on my turn, otherwise my seat controls (or a hint for spectators). */
function Controls({ table, onModal }: { table: PokerView; onModal: (m: Modal) => void }) {
  const meId = useGame((s) => s.me?.id);
  const busy = usePoker((s) => s.busy);
  const mine = table.seats.find((s) => s.user?.id === meId);
  const myTurn = !!mine && table.turn === mine.index && !!table.options && table.deadline !== null;
  const c = table.config;
  const free = table.seats.some((s) => !s.user);

  return (
    <div className="shrink-0 border-t border-line bg-panel/95 px-3 py-2.5 sm:px-5 sm:py-3">
      <div className="mx-auto w-full max-w-3xl">
        {myTurn ? (
          <ActionBar table={table} />
        ) : mine ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 text-xs font-semibold text-muted sm:text-sm">
              {mine.leaving
                ? 'Po této hře vstaneš od stolu.'
                : mine.stack === 0 && !mine.inHand
                  ? 'Došly ti žetony – dokup si, nebo vstaň.'
                  : mine.sittingOut
                    ? 'Máš pauzu – nové hry tě přeskočí.'
                    : mine.inHand && running(table) && !mine.folded
                      ? 'Jsi ve hře.'
                      : running(table)
                        ? 'Karty dostaneš v další hře.'
                        : 'Čekáš na další hru.'}
            </p>
            <button
              onClick={() => void sitOut(!mine.sittingOut)}
              disabled={busy || mine.leaving}
              className="btn-ghost flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs sm:text-sm"
            >
              {mine.sittingOut ? <Play className="size-4" /> : <Pause className="size-4" />}
              {mine.sittingOut ? 'Vrátit se' : 'Pauza'}
            </button>
            <button
              onClick={() => onModal({ kind: 'topup' })}
              disabled={busy || mine.leaving || mine.stack >= c.maxBuyIn || (mine.inHand && running(table))}
              title={mine.inHand && running(table) ? 'Dokoupit jde jen mezi hrami' : undefined}
              className="btn-ghost flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs sm:text-sm"
            >
              <Plus className="size-4" /> Dokoupit
            </button>
            <button onClick={() => onModal({ kind: 'stand' })} disabled={busy || mine.leaving} className="btn-ghost flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs sm:text-sm">
              <LogOut className="size-4" /> Vstát
            </button>
            <VerifyLink table={table} />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-muted sm:text-sm">
              {table.closing
                ? 'Místnost se zavírá.'
                : free
                  ? `Díváš se. Klikni na volné místo a přisedni (buy-in ${money(c.minBuyIn, c.currency)} – ${money(c.maxBuyIn, c.currency)}).`
                  : 'Díváš se. Stůl je plný.'}
            </p>
            <VerifyLink table={table} />
          </div>
        )}
      </div>
    </div>
  );
}

function VerifyLink({ table }: { table: PokerView }) {
  if (!table.lastHandId) return null;
  return (
    <Link href={`/ferovost?poker=${table.lastHandId}`} target="_blank" className="flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-dim hover:text-gold">
      <ShieldCheck className="size-4" /> <span className="hidden sm:inline">Ověřit hru #{table.lastHandId}</span>
      <span className="sm:hidden">#{table.lastHandId}</span>
    </Link>
  );
}

function TopUp({ table, onClose }: { table: PokerView; onClose: () => void }) {
  const meId = useGame((s) => s.me?.id);
  const mine = table.seats.find((s) => s.user?.id === meId);
  if (!mine) return null;
  const max = table.config.maxBuyIn - mine.stack;
  // Below the minimum buy-in you may fill up to it; otherwise any amount from 0,01.
  const min = Math.min(max, Math.max(1, table.config.minBuyIn - mine.stack));
  return (
    <BuyInDialog
      title="Dokoupit žetony"
      min={min}
      max={max}
      currency={table.config.currency}
      confirmLabel="Dokoupit"
      note={`U stolu můžeš mít nejvýš ${money(table.config.maxBuyIn, table.config.currency)}.`}
      onConfirm={topUp}
      onClose={onClose}
    />
  );
}

function StandText({ table }: { table: PokerView }) {
  const meId = useGame((s) => s.me?.id);
  const mine = table.seats.find((s) => s.user?.id === meId);
  if (!mine) return null;
  const inHand = mine.inHand && running(table) && !mine.folded;
  return (
    <p className="text-sm text-muted">
      {inHand
        ? 'Jsi v rozehrané hře – tvoje ruka se složí, až na tebe přijde řada, a žetony se ti vrátí po skončení hry.'
        : `Žetony (${money(mine.stack, table.config.currency)}) se ti hned vrátí na účet.`}
    </p>
  );
}
