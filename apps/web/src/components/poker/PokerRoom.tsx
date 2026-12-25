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
  const last = usePoker((s) => s.table);
  const failed = usePoker((s) => s.error);
  // The last view of a room that is being closed: the hand is over and everybody has their chips back.
  const closed = !!last?.closing && last.phase === 'waiting' && last.seats.every((s) => !s.user);
  const table = closed ? null : last;
  const error = closed ? 'Místnost je zavřená.' : failed;
  const status = useGame((s) => s.status);
  const chatCount = usePoker((s) => s.chat.length);
  const [chatOpen, setChatOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const [modal, setModal] = useState<Modal>(null);
  const meId = useGame((s) => s.me?.id);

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
    <div className="relative h-dvh overflow-hidden bg-bg">
      {/* the table, centred; room left for the corners (and the chat on wide screens) */}
      <div className="absolute inset-0 pb-44 pt-12 sm:pb-28 sm:pt-14 xl:pl-6 xl:pr-[18rem] xl:pt-4 2xl:pr-[20rem]">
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

      {/* top left: logo */}
      <Link href="/poker" onClick={() => play('ui')} className="absolute left-2 top-3 z-30 flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-muted opacity-90 transition-colors hover:bg-raised hover:text-fg hover:opacity-100 sm:left-4 sm:top-4" aria-label="Zpět do lobby">
        <ArrowLeft className="size-4 sm:size-5" />
        <Logo className="h-5! sm:h-6!" />
      </Link>

      {table?.closing && (
        <div className="absolute left-1/2 top-14 z-30 -translate-x-1/2 rounded-full border border-red/30 bg-[#2a1314]/90 px-3 py-1 text-center text-[11px] font-bold text-red-hi sm:top-4 sm:text-xs">
          Místnost se zavírá – hra se dohraje a žetony se vrátí na účet.
        </div>
      )}

      {/* top right: balance, sound, chat */}
      <div className="absolute right-3 top-3 z-30 flex items-start gap-2 sm:right-5 sm:top-4">
        <Wallet table={table} />
        <button onClick={() => setChatOpen(true)} className="relative grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-panel/80 text-muted hover:text-fg xl:hidden" aria-label="Chat">
          <MessageCircle className="size-4" />
          {unread > 0 && <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-gold px-1 text-[9px] font-black text-on-gold">{unread > 9 ? '9+' : unread}</span>}
        </button>
        <div className="hidden h-[min(19rem,42vh)] w-64 overflow-hidden rounded-xl border border-line bg-panel/90 shadow-2xl backdrop-blur xl:flex 2xl:w-72">
          <RoomChat closed={!!error} />
        </div>
      </div>

      {/* bottom: room info (left), my turn / hint (centre), my seat (right) */}
      {table && (
        <div className="absolute inset-x-0 bottom-0 z-30 flex flex-col gap-2 p-3 xl:pr-[18rem] 2xl:pr-[20rem] sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,34rem)_minmax(0,1fr)] sm:items-end sm:gap-4 sm:p-4">
          {/* on phones the action bar needs the room on my turn */}
          <div className={clsx('items-end justify-between gap-2 sm:contents', myTurnOf(table, meId) ? 'hidden' : 'flex')}>
            <Info table={table} />
            <MyControls table={table} onModal={setModal} />
          </div>
          <Center table={table} />
        </div>
      )}

      {/* chat drawer below xl */}
      <div className={clsx('fixed inset-0 z-40 xl:hidden', !chatOpen && 'pointer-events-none')}>
        <div className={clsx('absolute inset-0 bg-black/60 transition-opacity', chatOpen ? 'opacity-100' : 'opacity-0')} onClick={() => setChatOpen(false)} />
        <aside
          className={clsx(
            'absolute inset-y-0 right-0 flex w-[20rem] max-w-[88vw] border-l border-line bg-panel transition-transform',
            chatOpen ? 'translate-x-0' : 'translate-x-full',
          )}
        >
          <RoomChat onClose={() => setChatOpen(false)} closed={!!error} />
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

/** My balance in the room's currency + the sound toggle. */
function Wallet({ table }: { table: PokerView | null }) {
  const currency = table?.config.currency;
  const balance = useBalanceIn(currency);
  const ready = useGame((s) => s.me !== null);
  const muted = useSound((s) => s.muted);
  const setMuted = useSound((s) => s.setMuted);
  return (
    <>
      {currency && (
        <span className={clsx('flex h-9 items-center rounded-lg border bg-panel/80 px-2.5 text-xs font-bold sm:px-3 sm:text-sm', currency === 'czk' ? 'border-silver/25' : 'border-line')}>
          {ready ? <Money cents={balance} currency={currency} /> : <span className="h-4 w-16 animate-pulse rounded bg-raised" />}
        </span>
      )}
      <button
        onClick={() => {
          setMuted(!muted);
          if (muted) setTimeout(() => play('ui'), 0);
        }}
        className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-panel/80 text-muted hover:text-fg"
        aria-label={muted ? 'Zapnout zvuk' : 'Vypnout zvuk'}
        title={muted ? 'Zapnout zvuk' : 'Vypnout zvuk'}
      >
        {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
      </button>
    </>
  );
}

/** Bottom left: blinds, time per move and the currency (one line on phones). */
function Info({ table }: { table: PokerView }) {
  const c = table.config;
  const unit = c.currency === 'czk' ? ' Kč' : '';
  const blinds = `${formatMartinShort(c.smallBlind)} / ${formatMartinShort(c.bigBlind)}${unit}`;
  return (
    <div className="min-w-0 text-[11px] font-semibold leading-tight text-dim sm:col-start-1 sm:row-start-1 sm:justify-self-start">
      <p className="flex items-center gap-1.5 whitespace-nowrap sm:hidden">
        <CurrencyBadge currency={c.currency} className="px-1! py-px! text-[9px]!" />
        <span className="text-muted">{blinds}</span> · <span className="text-muted">{c.decisionMs / 1000} s</span>
      </p>
      <div className="hidden space-y-1 sm:block">
        <p className="truncate font-bold text-muted">{c.name}</p>
        <p className="whitespace-nowrap">
          Blindy <span className="text-muted">{blinds}</span>
        </p>
        <p className="whitespace-nowrap">
          <span className="text-muted">{c.decisionMs / 1000} s</span> na tah
        </p>
        <CurrencyBadge currency={c.currency} className="mt-0.5 px-1! py-px! text-[9px]!" />
      </div>
    </div>
  );
}

const running = (t: PokerView) => t.phase !== 'waiting' && t.phase !== 'showdown';
const myTurnOf = (t: PokerView, meId: string | undefined) => {
  const mine = t.seats.find((s) => s.user?.id === meId);
  return !!mine && t.turn === mine.index && !!t.options && t.deadline !== null;
};

/** Bottom centre: the action buttons on my turn, otherwise a short hint. */
function Center({ table }: { table: PokerView }) {
  const meId = useGame((s) => s.me?.id);
  const mine = table.seats.find((s) => s.user?.id === meId);
  const myTurn = myTurnOf(table, meId);
  const c = table.config;
  const free = table.seats.some((s) => !s.user);
  if (myTurn) {
    return (
      <div className="w-full rounded-2xl border border-line bg-panel/90 p-2.5 shadow-2xl backdrop-blur sm:col-start-2 sm:row-start-1">
        <ActionBar table={table} />
      </div>
    );
  }
  const hint = mine
    ? mine.leaving
      ? 'Po této hře vstaneš od stolu.'
      : mine.stack === 0 && !mine.inHand
        ? 'Došly ti žetony – dokup si, nebo vstaň.'
        : mine.sittingOut
          ? 'Máš pauzu – nové hry tě přeskočí.'
          : mine.inHand && running(table) && !mine.folded
            ? null
            : running(table)
              ? 'Karty dostaneš v další hře.'
              : null
    : table.closing
      ? null
      : free
        ? `Díváš se. Klikni na volné místo a přisedni (buy-in ${money(c.minBuyIn, c.currency)} – ${money(c.maxBuyIn, c.currency)}).`
        : 'Díváš se. Stůl je plný.';
  if (!hint) return <div className="hidden sm:col-start-2 sm:row-start-1 sm:block" />;
  return <p className="text-center text-xs font-semibold text-muted sm:col-start-2 sm:row-start-1 sm:self-center">{hint}</p>;
}

/** Bottom right: pause, top up, stand up, fairness link. */
function MyControls({ table, onModal }: { table: PokerView; onModal: (m: Modal) => void }) {
  const meId = useGame((s) => s.me?.id);
  const busy = usePoker((s) => s.busy);
  const mine = table.seats.find((s) => s.user?.id === meId);
  const c = table.config;
  const btn = 'flex h-8 items-center gap-1.5 rounded-lg border border-line bg-panel/80 px-2 text-xs font-semibold text-muted transition-colors hover:text-fg disabled:opacity-40 disabled:hover:text-muted 2xl:px-2.5';
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5 sm:flex-nowrap sm:col-start-3 sm:row-start-1 sm:justify-self-end">
      <VerifyLink table={table} />
      {mine && (
        <>
          <button onClick={() => void sitOut(!mine.sittingOut)} disabled={busy || mine.leaving} className={btn} title={mine.sittingOut ? 'Vrátit se do hry' : 'Pauza – nové hry tě přeskočí'}>
            {mine.sittingOut ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
            <span className="hidden lg:inline xl:hidden 2xl:inline">{mine.sittingOut ? 'Vrátit se' : 'Pauza'}</span>
          </button>
          <button
            onClick={() => onModal({ kind: 'topup' })}
            disabled={busy || mine.leaving || mine.stack >= c.maxBuyIn || (mine.inHand && running(table))}
            title={mine.inHand && running(table) ? 'Dokoupit jde jen mezi hrami' : 'Dokoupit žetony'}
            className={btn}
          >
            <Plus className="size-3.5" />
            <span className="hidden lg:inline xl:hidden 2xl:inline">Dokoupit</span>
          </button>
          <button onClick={() => onModal({ kind: 'stand' })} disabled={busy || mine.leaving} className={btn} title="Vstát od stolu">
            <LogOut className="size-3.5" />
            <span className="hidden lg:inline xl:hidden 2xl:inline">Vstát</span>
          </button>
        </>
      )}
    </div>
  );
}

function VerifyLink({ table }: { table: PokerView }) {
  if (!table.lastHandId) return null;
  return (
    <Link href={`/ferovost?poker=${table.lastHandId}`} target="_blank" className="flex h-8 items-center gap-1 rounded-lg px-1.5 text-xs font-semibold text-dim hover:text-gold" title={`Ověřit hru #${table.lastHandId}`}>
      <ShieldCheck className="size-3.5" /> <span className="hidden 2xl:inline">Ověřit</span> #{table.lastHandId}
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
