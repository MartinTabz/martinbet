import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Preview } from './Preview';

// Development-only mock of the poker lobby and room (no login, no game server).
export default function Page() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return (
    <Suspense>
      <Preview />
    </Suspense>
  );
}
