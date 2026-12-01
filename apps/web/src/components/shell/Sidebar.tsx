'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { Logo } from '@/components/ui/Logo';
import { play } from '@/lib/sound';
import { NAV, NAV_ACCOUNT, NAV_ADMIN } from './nav';
import { Chat } from './Chat';

function Item({ href, label, icon: Icon, soon, onNavigate }: { href: string; label: string; icon: React.ElementType; soon?: boolean; onNavigate?: () => void }) {
  const path = usePathname();
  const active = href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      onClick={() => {
        play('ui');
        onNavigate?.();
      }}
      className={clsx(
        'group flex items-center gap-3 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors',
        active ? 'border-gold/30 bg-gold/10 text-gold-hi' : 'border-transparent text-muted hover:bg-raised hover:text-fg',
      )}
    >
      <Icon className={clsx('size-[18px]', active ? 'text-gold' : 'text-dim group-hover:text-muted')} />
      <span className="flex-1">{label}</span>
      {soon && <span className="rounded-md border border-line bg-raised px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted">Brzy</span>}
    </Link>
  );
}

/**
 * Game links, then (optionally) the account box and the chat. On desktop the account links live in
 * the dropdown under the name in the top bar; on mobile the chat is the floating bubble.
 */
export function Sidebar({
  isAdmin,
  onNavigate,
  showLogo = true,
  showAccount = true,
  showChat = true,
}: {
  isAdmin: boolean;
  onNavigate?: () => void;
  showLogo?: boolean;
  showAccount?: boolean;
  showChat?: boolean;
}) {
  return (
    <nav className="flex h-full flex-col gap-3 p-3">
      {showLogo && (
        <Link href="/" onClick={onNavigate} className="flex h-10 items-center px-2" aria-label="MartinBet – domů">
          <Logo className="h-8" />
        </Link>
      )}

      <div className="space-y-0.5">
        {NAV.map((n) => (
          <Item key={n.href} {...n} onNavigate={onNavigate} />
        ))}
      </div>

      {showAccount && (
        <div className="space-y-0.5 rounded-xl border border-line bg-card/60 p-1">
          {NAV_ACCOUNT.map((n) => (
            <Item key={n.href} {...n} onNavigate={onNavigate} />
          ))}
          {isAdmin && <Item {...NAV_ADMIN} onNavigate={onNavigate} />}
        </div>
      )}

      {showChat && <Chat />}
    </nav>
  );
}
