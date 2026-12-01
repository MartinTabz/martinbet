import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PokerRoom } from '@/components/poker/PokerRoom';

export const metadata: Metadata = { title: 'Poker' };

export default async function PokerRoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tableId = Number(id);
  if (!Number.isSafeInteger(tableId) || tableId <= 0) notFound();
  return <PokerRoom tableId={tableId} />;
}
