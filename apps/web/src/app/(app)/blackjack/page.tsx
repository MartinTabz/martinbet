import type { Metadata } from 'next';
import { Blackjack } from '@/components/blackjack/Blackjack';

export const metadata: Metadata = { title: 'Blackjack' };

export default function BlackjackPage() {
  return <Blackjack />;
}
