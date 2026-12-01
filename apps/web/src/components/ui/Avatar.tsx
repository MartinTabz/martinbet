import clsx from 'clsx';

/**
 * A round 1:1 avatar. It never shrinks or squeezes (Tailwind's preflight gives images `max-width: 100%`,
 * which turned a squeezed avatar into a pill), so size it with `size-*` only.
 */
export function Avatar({ src, name, className }: { src: string | null; name: string; className?: string }) {
  const base = 'aspect-square size-8 max-w-none shrink-0 grow-0 rounded-full bg-raised';
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={clsx(base, 'object-cover', className)} />;
  }
  return <span className={clsx(base, 'grid place-items-center text-xs font-bold text-gold', className)}>{name.slice(0, 1).toUpperCase()}</span>;
}
