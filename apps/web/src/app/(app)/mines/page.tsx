import type { Metadata } from 'next';
import { Mines } from '@/components/mines/Mines';

export const metadata: Metadata = { title: 'Miny' };

export default function MinesPage() {
  return <Mines />;
}
