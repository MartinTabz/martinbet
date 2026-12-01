import { notFound } from 'next/navigation';
import { Preview } from './Preview';

// Development-only mock of the dice page (no login, no game server).
export default function Page() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return (
    <main className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
      <Preview />
    </main>
  );
}
