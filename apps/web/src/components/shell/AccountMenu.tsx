'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { play } from '@/lib/sound';
import { NAV_ACCOUNT, NAV_ADMIN } from './nav';

/** Avatar + name in the top bar; opens Vklad, Profil a historie, Férovost (and Admin). */
export function AccountMenu({ name, avatar, isAdmin }: { name: string; avatar: string | null; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const path = usePathname();
  const items = isAdmin ? [...NAV_ACCOUNT, NAV_ADMIN] : NAV_ACCOUNT;

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative hidden sm:block">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          play('ui');
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        className={clsx('flex items-center gap-2 rounded-lg p-1 pr-2 transition-colors hover:bg-raised', open && 'bg-raised')}
      >
        <Avatar src={avatar} name={name} />
        <span className="hidden max-w-32 truncate text-sm font-semibold md:inline">{name}</span>
        <ChevronDown className={clsx('size-4 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-60 origin-top-right space-y-0.5 rounded-xl border border-line bg-panel p-1 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.7)] motion-safe:animate-fade-up"
        >
          {items.map(({ href, label, icon: Icon }) => {
            const active = path === href || path.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                role="menuitem"
                onClick={() => play('ui')}
                className={clsx(
                  'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors',
                  active ? 'bg-gold/10 text-gold-hi' : 'text-muted hover:bg-raised hover:text-fg',
                )}
              >
                <Icon className={clsx('size-[18px]', active ? 'text-gold' : 'text-dim group-hover:text-muted')} />
                {label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
