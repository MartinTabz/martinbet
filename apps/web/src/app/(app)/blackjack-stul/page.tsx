import type { Metadata } from 'next';
import { BjTable } from '@/components/bjtable/BjTable';

export const metadata: Metadata = { title: 'Blackjack stůl' };

export default function BlackjackTablePage() {
  return <BjTable />;
}
