import { redirect } from 'next/navigation';
import { getProfile } from '@/lib/supabase/server';
import { GameProvider } from '@/components/shell/GameProvider';

/** Full-screen game rooms (poker): signed-in players only, no sidebar. */
export default async function RoomLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile();
  if (!profile) redirect('/login');
  if (profile.status !== 'active') redirect('/cekarna');
  return <GameProvider>{children}</GameProvider>;
}
