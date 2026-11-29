import { notFound } from 'next/navigation';
import { Preview } from './Preview';

// Development-only mock of the roulette page (no login, no game server).
export default function Page() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <Preview />;
}
