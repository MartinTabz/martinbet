/** Pegs in a triangle with a ball on top – sized and coloured like a lucide icon. */
export function PlinkoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <circle cx="12" cy="4.5" r="2.5" />
      <circle cx="9" cy="11" r="1.5" />
      <circle cx="15" cy="11" r="1.5" />
      <circle cx="6" cy="16" r="1.5" />
      <circle cx="12" cy="16" r="1.5" />
      <circle cx="18" cy="16" r="1.5" />
      <rect x="3" y="19.5" width="18" height="2" rx="1" />
    </svg>
  );
}
