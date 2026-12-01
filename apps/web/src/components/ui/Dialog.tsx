'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';

/** A centered modal; closes on Escape and on a click outside. */
export function Dialog({ title, onClose, children, wide }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto p-4" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className={`card relative w-full animate-pop p-5 shadow-2xl sm:p-6 ${wide ? 'max-w-lg' : 'max-w-sm'}`}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button onClick={onClose} className="-mr-1 -mt-1 grid size-8 place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg" aria-label="Zavřít">
            <X className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
