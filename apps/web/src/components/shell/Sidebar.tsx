'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { LogOut } from 'lucide-react';
import { useGame } from '@/lib/game/store';
import { NAV, NAV_ACCOUNT, NAV_ADMIN } from './nav';

function Item({ href, label, icon: Icon, soon, onNavigate }: { href: string; label: string; icon: React.ElementType; soon?: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  const active = href === '/' ? path === '/' : path.startsWith(href);
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={clsx(
        'group flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors',
        active ? 'border-gold/30 bg-gold/10 text-gold-hi' : 'border-transparent text-muted hover:bg-raised hover:text-fg',
      )}
    >
      <Icon className={clsx('size-[18px]', active ? 'text-gold' : 'text-dim group-hover:text-muted')} />
      <span className="flex-1">{label}</span>
      {soon && <span className="rounded-md border border-line bg-raised px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted">Brzy</span>}
    </Link>
  );
}

export function Sidebar({ isAdmin, onNavigate }: { isAdmin: boolean; onNavigate?: () => void }) {
  const online = useGame((s) => s.online);
  const status = useGame((s) => s.status);
  return (
    <nav className="flex h-full flex-col gap-4 p-3">
      <div className="grid grid-cols-1 rounded-xl border border-line bg-bg p-1">
        <span className="btn-gold rounded-lg py-2 text-center text-sm">Kasino</span>
      </div>

      <div className="space-y-1">
        {NAV.map((n) => (
          <Item key={n.href} {...n} onNavigate={onNavigate} />
        ))}
      </div>

      <div className="space-y-1 rounded-xl border border-line bg-card/60 p-1.5">
        {NAV_ACCOUNT.map((n) => (
          <Item key={n.href} {...n} onNavigate={onNavigate} />
        ))}
        {isAdmin && <Item {...NAV_ADMIN} onNavigate={onNavigate} />}
      </div>

      <div className="mt-auto space-y-2">
        <div className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-muted">
          <span className={clsx('size-2 rounded-full', status === 'online' ? 'bg-green shadow-[0_0_8px] shadow-green' : status === 'connecting' ? 'bg-gold' : 'bg-red')} />
          {status === 'online' ? `${online} ${online === 1 ? 'hráč' : online >= 2 && online <= 4 ? 'hráči' : 'hráčů'} online` : status === 'connecting' ? 'Připojuji…' : 'Odpojeno'}
        </div>
        <form action="/auth/signout" method="post">
          <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-muted hover:bg-raised hover:text-fg">
            <LogOut className="size-[18px] text-dim" /> Odhlásit
          </button>
        </form>
      </div>
    </nav>
  );
}
