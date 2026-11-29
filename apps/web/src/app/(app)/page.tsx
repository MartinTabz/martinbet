import type { Metadata } from 'next';
import { Roulette } from '@/components/roulette/Roulette';

export const metadata: Metadata = { title: 'Ruleta' };

export default function HomePage() {
  return <Roulette />;
}
