import type { Metadata } from 'next';
import { Lobby } from '@/components/poker/Lobby';

export const metadata: Metadata = { title: 'Poker' };

export default function PokerLobbyPage() {
  return <Lobby />;
}
