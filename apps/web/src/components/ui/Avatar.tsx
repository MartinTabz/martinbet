import clsx from 'clsx';

export function Avatar({ src, name, className }: { src: string | null; name: string; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className={clsx('size-8 shrink-0 rounded-full bg-raised object-cover', className)} />;
  }
  return (
    <span className={clsx('grid size-8 shrink-0 place-items-center rounded-full bg-raised text-xs font-bold text-gold', className)}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
