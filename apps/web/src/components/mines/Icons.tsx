import clsx from 'clsx';

/** Faceted emerald. */
export function GemIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={clsx('drop-shadow-[0_0_12px_rgb(63_209_133/0.55)]', className)} aria-hidden>
      <defs>
        <linearGradient id="gem-a" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9bffcf" />
          <stop offset="1" stopColor="#1fae63" />
        </linearGradient>
        <linearGradient id="gem-b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4fe39a" />
          <stop offset="1" stopColor="#0d7a43" />
        </linearGradient>
      </defs>
      <path d="M18 8h28l14 16-28 34L4 24z" fill="url(#gem-b)" />
      <path d="M18 8h28l14 16H4z" fill="url(#gem-a)" />
      <path d="M4 24h56L32 58z" fill="#16a35a" opacity=".55" />
      <path d="M18 8l6 16 8-16 8 16 6-16" fill="none" stroke="#d9fff0" strokeOpacity=".55" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M24 24l8 34 8-34" fill="none" stroke="#0b5e34" strokeOpacity=".5" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M14 14l4-4" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity=".8" />
    </svg>
  );
}

/** Round bomb with a lit fuse. */
export function BombIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={clsx('drop-shadow-[0_0_12px_rgb(240_100_107/0.55)]', className)} aria-hidden>
      <defs>
        <radialGradient id="bomb-a" cx=".38" cy=".35" r=".75">
          <stop offset="0" stopColor="#5b5e68" />
          <stop offset=".55" stopColor="#24252b" />
          <stop offset="1" stopColor="#0d0d10" />
        </radialGradient>
      </defs>
      <circle cx="30" cy="38" r="20" fill="url(#bomb-a)" />
      <rect x="34" y="13" width="12" height="9" rx="2" transform="rotate(40 40 17)" fill="#3a3c44" />
      <path d="M44 14c3-5 8-6 11-3" fill="none" stroke="#b08a4a" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="56" cy="10" r="4" fill="#ffd76e" />
      <circle cx="56" cy="10" r="2" fill="#fff" />
      <ellipse cx="22" cy="30" rx="5" ry="3.5" transform="rotate(-35 22 30)" fill="#fff" opacity=".22" />
    </svg>
  );
}
