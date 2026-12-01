import type { Metadata } from 'next';
import { Crash } from '@/components/crash/Crash';

export const metadata: Metadata = { title: 'Crash' };

export default function CrashPage() {
  return <Crash />;
}
