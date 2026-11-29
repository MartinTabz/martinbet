import clsx from 'clsx';

export function Logo({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.svg" alt="MartinBet" className={clsx('h-8 w-auto select-none', className)} draggable={false} />;
}
