import { useId } from 'react';
import clsx from 'clsx';
import type { Currency } from '@martinbet/shared';

/** The Martin coin. */
export function Coin({ className }: { className?: string }) {
  // Unique per coin: a gradient defined inside a hidden element would not paint the others.
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" className={clsx('size-4 shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE08A" />
          <stop offset=".55" stopColor="#F5B82E" />
          <stop offset="1" stopColor="#C98A12" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="11" fill={`url(#${id})`} />
      <circle cx="12" cy="12" r="8.2" fill="none" stroke="#8a5d07" strokeOpacity=".45" strokeWidth="1.2" />
      <path d="M7.2 16.2V7.8h1.7l3.1 4.3 3.1-4.3h1.7v8.4h-1.9v-5.3L12 14.6l-2.9-3.7v5.3z" fill="#5c3d04" />
    </svg>
  );
}

/** The silver Kč coin (admin-only currency for games against other players). */
export function CzkCoin({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 24 24" className={clsx('size-4 shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FAFBFD" />
          <stop offset=".55" stopColor="#C4C8D0" />
          <stop offset="1" stopColor="#8D929C" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="11" fill={`url(#${id})`} />
      <circle cx="12" cy="12" r="8.2" fill="none" stroke="#4d525c" strokeOpacity=".45" strokeWidth="1.2" />
      <text x="12" y="15.6" textAnchor="middle" fontSize="9.5" fontWeight="800" fontFamily="Montserrat, system-ui, sans-serif" fill="#3a3e46">
        Kč
      </text>
    </svg>
  );
}

const fmt = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function Amount({ cents, className, coinClass }: { cents: number; className?: string; coinClass?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 tabular-nums', className)}>
      <Coin className={coinClass} />
      {fmt.format(cents / 100)}
    </span>
  );
}

/** Amount with the coin of its currency; Kč are silver. */
export function Money({ cents, currency, className, coinClass }: { cents: number; currency: Currency; className?: string; coinClass?: string }) {
  if (currency === 'martin') return <Amount cents={cents} className={className} coinClass={coinClass} />;
  return (
    <span className={clsx('inline-flex items-center gap-1.5 tabular-nums text-silver', className)}>
      <CzkCoin className={coinClass} />
      {fmt.format(cents / 100)}
    </span>
  );
}
