import clsx from 'clsx';

/** The Martin coin. */
export function Coin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={clsx('size-4 shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id="coin-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE08A" />
          <stop offset=".55" stopColor="#F5B82E" />
          <stop offset="1" stopColor="#C98A12" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="11" fill="url(#coin-g)" />
      <circle cx="12" cy="12" r="8.2" fill="none" stroke="#8a5d07" strokeOpacity=".45" strokeWidth="1.2" />
      <path d="M7.2 16.2V7.8h1.7l3.1 4.3 3.1-4.3h1.7v8.4h-1.9v-5.3L12 14.6l-2.9-3.7v5.3z" fill="#5c3d04" />
    </svg>
  );
}

export function Amount({ cents, className, coinClass }: { cents: number; className?: string; coinClass?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 tabular-nums', className)}>
      <Coin className={coinClass} />
      {new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100)}
    </span>
  );
}
