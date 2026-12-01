'use client';

import Link from 'next/link';
import clsx from 'clsx';
import { LogOut, Menu, Plus, Volume2, VolumeX } from 'lucide-react';
import { useGame } from '@/lib/game/store';
import { play, useSound } from '@/lib/sound';
import { Amount, Money } from '@/components/ui/Coin';
import { Logo } from '@/components/ui/Logo';
import { AccountMenu } from './AccountMenu';

export function Topbar({ name, avatar, isAdmin, onMenu }: { name: string; avatar: string | null; isAdmin: boolean; onMenu: () => void }) {
  const balance = useGame((s) => s.balance);
  const balanceCzk = useGame((s) => s.balanceCzk);
  const ready = useGame((s) => s.me !== null);
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-panel/90 px-3 backdrop-blur sm:px-5">
      <Link href="/" className="shrink-0 lg:hidden" aria-label="MartinBet – domů">
        <Logo className="h-5 sm:h-8" />
      </Link>

      <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:flex-none sm:gap-2">
        {balanceCzk > 0 && (
          <span
            className="hidden h-10 items-center rounded-lg border border-silver/25 bg-bg px-3 text-sm font-bold sm:flex"
            title="Kč – hraje se o ně jen proti ostatním hráčům (poker)"
          >
            <Money cents={balanceCzk} currency="czk" />
          </span>
        )}
        <div className="flex h-10 min-w-0 flex-1 items-stretch overflow-hidden rounded-lg border border-line bg-bg sm:flex-none">
          <span className="flex min-w-0 flex-1 items-center whitespace-nowrap px-2 text-[13px] font-bold sm:px-4 sm:text-sm">
            {ready ? <Amount cents={balance} /> : <span className="h-4 w-20 animate-pulse rounded bg-raised" />}
          </span>
          <Link href="/vklad" className="btn-gold flex items-center gap-1 px-2.5 text-sm sm:px-4">
            <Plus className="size-4 sm:hidden" />
            <span className="hidden sm:inline">Vklad</span>
          </Link>
        </div>
        <SoundToggle className="hidden sm:grid" />
        <AccountMenu name={name} avatar={avatar} isAdmin={isAdmin} />
        <form action="/auth/signout" method="post" className="hidden sm:block">
          <button className="grid size-10 place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg" aria-label="Odhlásit" title="Odhlásit">
            <LogOut className="size-5" />
          </button>
        </form>
        <button
          onClick={() => {
            play('ui');
            onMenu();
          }}
          className="btn-ghost grid size-9 shrink-0 place-items-center rounded-lg sm:size-10 lg:hidden"
          aria-label="Menu"
        >
          <Menu className="size-5" />
        </button>
      </div>
    </header>
  );
}

/** Mute / unmute. `withLabel` = a full-width row for the mobile menu. */
export function SoundToggle({ className, withLabel }: { className?: string; withLabel?: boolean }) {
  const muted = useSound((s) => s.muted);
  const setMuted = useSound((s) => s.setMuted);
  const Icon = muted ? VolumeX : Volume2;
  return (
    <button
      onClick={() => {
        setMuted(!muted);
        if (muted) setTimeout(() => play('ui'), 0);
      }}
      className={clsx(
        withLabel
          ? 'btn-ghost flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm'
          : 'size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg',
        className,
      )}
      aria-label={muted ? 'Zapnout zvuk' : 'Vypnout zvuk'}
      title={muted ? 'Zapnout zvuk' : 'Vypnout zvuk'}
    >
      <Icon className={clsx('size-5', withLabel && muted && 'text-muted')} />
      {withLabel && (muted ? 'Zvuk vypnutý' : 'Zvuk zapnutý')}
    </button>
  );
}
