import type { Metadata } from 'next';
import { Dice } from '@/components/dice/Dice';

export const metadata: Metadata = { title: 'Kostky' };

export default function DicePage() {
  return <Dice />;
}
