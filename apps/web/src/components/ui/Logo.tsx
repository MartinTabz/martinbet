import clsx from 'clsx';

/** The default height applies only when `className` sets none (two h-* classes would fight by CSS order). */
export function Logo({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.svg" alt="MartinBet" className={clsx('w-auto select-none', !/(^|\s)(\w+:)?h-/.test(className ?? '') && 'h-8', className)} draggable={false} />;
}
