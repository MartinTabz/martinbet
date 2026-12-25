'use client';

import { useEffect } from 'react';
import { WifiOff } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';

/** Shown when a page cannot be rendered, mostly because the database does not answer. The player stays signed in. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="card w-full max-w-md p-8 text-center">
        <Logo className="mx-auto h-10" />
        <div className="mx-auto mt-8 grid size-14 place-items-center rounded-full border border-line bg-raised">
          <WifiOff className="size-7 text-gold" />
        </div>
        <h1 className="mt-4 text-xl font-bold">Stránku se nepodařilo načíst</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">Nejspíš jde jen o krátký výpadek. Zkus to za chvilku znovu.</p>
        <button onClick={() => retry()} className="btn-gold mt-6 w-full rounded-lg py-2.5 text-sm">
          Zkusit znovu
        </button>
      </div>
    </main>
  );
}
