import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Fairness } from './Fairness';

export const metadata: Metadata = { title: 'Férovost' };

export default function FairnessPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Férovost</h1>
        <p className="mt-1 text-sm text-muted">Každé kolo si můžeš sám ověřit.</p>
      </div>
      <Suspense>
        <Fairness />
      </Suspense>
    </div>
  );
}
