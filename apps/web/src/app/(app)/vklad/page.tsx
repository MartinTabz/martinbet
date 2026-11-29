import type { Metadata } from 'next';
import { Deposit } from './Deposit';

export const metadata: Metadata = { title: 'Vklad' };

export default function DepositPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Vklad</h1>
        <p className="mt-1 text-sm text-muted">Dobij si Martiny. Až 10 000 za hodinu.</p>
      </div>
      <Deposit />
    </div>
  );
}
