import clsx from 'clsx';
import { chips } from './layout';
import type { PokerCurrency } from '@martinbet/shared';


const CHIP = [
  { min: 100_000_00, color: '#e8b93a' },
  { min: 1_000_00, color: '#7b3fe4' },
  { min: 100_00, color: '#26272d' },
  { min: 25_00, color: '#1f9d5a' },
  { min: 10_00, color: '#2f6fe0' },
  { min: 5_00, color: '#d8343c' },
  { min: 0, color: '#f3f3f5' },
];

function Chip({ color, className, style }: { color: string; className?: string; style?: React.CSSProperties }) {
  return (
    <span
      className={clsx('block size-4 rounded-full border-[2.5px] border-dashed border-white/80 shadow-[0_1px_0_rgb(0_0_0/0.6)] sm:size-[18px]', className)}
      style={{ ...style, backgroundColor: color, borderColor: color === '#f3f3f5' ? '#2f6fe0' : 'rgb(255 255 255 / 0.85)' }}
    />
  );
}

/** A little stack of chips with the amount. */
export function Chips({ amount, currency, label, big }: { amount: number; currency: PokerCurrency; label?: string; big?: boolean }) {
  const color = CHIP.find((c) => amount >= c.min)!.color;
  const height = Math.min(4, 1 + Math.floor(Math.log10(Math.max(1, amount / 100)) + 0.5));
  return (
    <div className={clsx('flex animate-pop items-center gap-1 rounded-full [--pk-chip:16px] sm:[--pk-chip:18px] bg-black/45 py-0.5 pl-0.5 pr-2 shadow-lg', big && 'sm:py-1 sm:pl-1 sm:pr-2.5')}>
      <span className="relative block w-4 sm:w-[18px]" style={{ height: `calc(${height - 1} * 3px + var(--pk-chip, 16px))` }}>
        {Array.from({ length: height }, (_, i) => (
          <Chip key={i} color={color} className="absolute left-0" style={{ bottom: i * 3 }} />
        ))}
      </span>
      <span className={clsx('flex flex-col leading-none', big ? 'text-xs sm:text-sm' : 'text-[11px] sm:text-xs')}>
        {label && <span className="text-[9px] font-bold uppercase tracking-wide text-white/55">{label}</span>}
        <span className={clsx('font-extrabold tabular-nums', currency === 'czk' ? 'text-silver-hi' : 'text-white')}>
          {chips(amount)}
          {currency === 'czk' && <span className="ml-0.5 text-[0.8em]">Kč</span>}
        </span>
      </span>
    </div>
  );
}
