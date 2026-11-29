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
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 border-r border-line bg-panel lg:block">
          <Sidebar isAdmin={isAdmin} />
        </aside>

        <div className={clsx('fixed inset-0 z-40 lg:hidden', !open && 'pointer-events-none')}>
          <div className={clsx('absolute inset-0 bg-black/60 transition-opacity', open ? 'opacity-100' : 'opacity-0')} onClick={() => setOpen(false)} />
          <aside className={clsx('absolute inset-y-0 left-0 w-72 border-r border-line bg-panel transition-transform', open ? 'translate-x-0' : '-translate-x-full')}>
            <button onClick={() => setOpen(false)} className="absolute right-3 top-3 text-muted" aria-label="Zavřít menu">
              <X className="size-5" />
            </button>
            <div className="h-full pt-10">
              <Sidebar isAdmin={isAdmin} onNavigate={() => setOpen(false)} />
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
