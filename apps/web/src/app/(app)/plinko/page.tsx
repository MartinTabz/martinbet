import type { Metadata } from 'next';
import { Plinko } from '@/components/plinko/Plinko';

export const metadata: Metadata = { title: 'Plinko' };

export default function PlinkoPage() {
  return <Plinko />;
}
