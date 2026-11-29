'use client';

import { useState } from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { GameProvider } from './GameProvider';

export function AppShell({ name, avatar, isAdmin, children }: { name: string; avatar: string | null; isAdmin: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <GameProvider>
      <div className="flex min-h-dvh">
        <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 border-r border-line bg-panel lg:block">
          <Sidebar isAdmin={isAdmin} />
        </aside>

        <div className={clsx('fixed inset-0 z-40 lg:hidden', !open && 'pointer-events-none')}>
          <div className={clsx('absolute inset-0 bg-black/60 transition-opacity', open ? 'opacity-100' : 'opacity-0')} onClick={() => setOpen(false)} />
          <aside className={clsx('absolute inset-y-0 left-0 w-80 max-w-[88vw] border-r border-line bg-panel transition-transform', open ? 'translate-x-0' : '-translate-x-full')}>
            <button onClick={() => setOpen(false)} className="absolute right-3 top-3 text-muted" aria-label="Zavřít menu">
              <X className="size-5" />
            </button>
            <div className="flex h-full flex-col">
              <div className="min-h-0 flex-1">
                <Sidebar isAdmin={isAdmin} onNavigate={() => setOpen(false)} />
              </div>
              <form action="/auth/signout" method="post" className="border-t border-line p-3 sm:hidden">
                <button className="btn-ghost w-full rounded-lg py-2.5 text-sm">Odhlásit</button>
              </form>
            </div>
          </aside>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar name={name} avatar={avatar} onMenu={() => setOpen(true)} />
          <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-5 sm:px-6 sm:py-8">{children}</main>
        </div>
      </div>
    </GameProvider>
  );
}
