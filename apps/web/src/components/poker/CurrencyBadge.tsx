import clsx from 'clsx';
import type { PokerCurrency } from '@martinbet/shared';
import { Coin, CzkCoin } from '@/components/ui/Coin';

/** "Martiny" in gold / "Kč" in silver. */
export function CurrencyBadge({ currency, className }: { currency: PokerCurrency; className?: string }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide',
        currency === 'czk' ? 'border-silver/35 bg-silver/10 text-silver' : 'border-gold/35 bg-gold/10 text-gold-hi',
        className,
      )}
    >
      {currency === 'czk' ? <CzkCoin className="size-3.5" /> : <Coin className="size-3.5" />}
      {currency === 'czk' ? 'Kč' : 'Martiny'}
    </span>
  );
}
