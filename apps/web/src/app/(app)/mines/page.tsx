import type { Metadata } from 'next';
import { Bomb } from 'lucide-react';

export const metadata: Metadata = { title: 'Mines' };

export default function MinesPage() {
  return (
    <div className="card grid place-items-center px-6 py-20 text-center">
      <div className="grid size-16 place-items-center rounded-2xl border border-gold/30 bg-gold/10">
        <Bomb className="size-8 text-gold" />
      </div>
      <h1 className="mt-5 text-2xl font-extrabold">Mines už brzy</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">Odkrývej políčka, vyhýbej se minám a vyber výhru včas. Zatím si zatoč ruletu.</p>
      <a href="/" className="btn-gold mt-6 rounded-lg px-5 py-2.5 text-sm">Na ruletu</a>
    </div>
  );
}
