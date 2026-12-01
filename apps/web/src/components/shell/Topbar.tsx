'use client';

import Link from 'next/link';
import { LogOut, Menu, Plus, Volume2, VolumeX } from 'lucide-react';
import { useGame } from '@/lib/game/store';
import { play, useSound } from '@/lib/sound';
import { Amount, Money } from '@/components/ui/Coin';
import { Avatar } from '@/components/ui/Avatar';
import { Logo } from '@/components/ui/Logo';

export function Topbar({ name, avatar, onMenu }: { name: string; avatar: string | null; onMenu: () => void }) {
  const balance = useGame((s) => s.balance);
  const balanceCzk = useGame((s) => s.balanceCzk);
  const ready = useGame((s) => s.me !== null);
  const muted = useSound((s) => s.muted);
  const setMuted = useSound((s) => s.setMuted);
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-panel/90 px-3 backdrop-blur sm:px-5">
      <button onClick={() => { play('ui'); onMenu(); }} className="btn-ghost grid size-9 shrink-0 place-items-center rounded-lg lg:hidden" aria-label="Menu">
        <Menu className="size-5" />
      </button>
      <Link href="/" className="shrink-0 lg:hidden" aria-label="MartinBet – domů">
        <Logo className="h-6" />
      </Link>

      <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
        {balanceCzk > 0 && (
          <span
            className="flex h-10 items-center rounded-lg border border-silver/25 bg-bg px-2.5 text-sm font-bold sm:px-3"
            title="Kč – hraje se o ně jen proti ostatním hráčům (poker)"
          >
            <Money cents={balanceCzk} currency="czk" />
          </span>
        )}
        <div className="flex h-10 items-stretch overflow-hidden rounded-lg border border-line bg-bg">
          <span className="flex items-center px-2.5 text-sm font-bold sm:px-4">
            {ready ? <Amount cents={balance} /> : <span className="h-4 w-20 animate-pulse rounded bg-raised" />}
          </span>
          <Link href="/vklad" className="btn-gold flex items-center gap-1 px-3 text-sm sm:px-4">
            <Plus className="size-4 sm:hidden" />
            <span className="hidden sm:inline">Vklad</span>
          </Link>
        </div>
        <button
          onClick={() => {
            setMuted(!muted);
            if (muted) setTimeout(() => play('ui'), 0);
          }}
          className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg"
          aria-label={muted ? 'Zapnout zvuk' : 'Vypnout zvuk'}
          title={muted ? 'Zapnout zvuk' : 'Vypnout zvuk'}
        >
          {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </button>
        <Link href="/profil" className="hidden items-center gap-2 rounded-lg p-1 hover:bg-raised sm:flex sm:pr-3">
          <Avatar src={avatar} name={name} />
          <span className="hidden max-w-32 truncate text-sm font-semibold md:inline">{name}</span>
        </Link>
        <form action="/auth/signout" method="post" className="hidden sm:block">
          <button className="grid size-10 place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg" aria-label="Odhlásit" title="Odhlásit">
            <LogOut className="size-5" />
          </button>
        </form>
      </div>
    </header>
  );
}
