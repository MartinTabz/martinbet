import { redirect } from 'next/navigation';
import { getProfile } from '@/lib/supabase/server';
import { AppShell } from '@/components/shell/AppShell';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile();
  if (!profile) redirect('/login');
  if (profile.status !== 'active') redirect('/cekarna');
  return (
    <AppShell name={profile.username} avatar={profile.avatar_url} isAdmin={profile.role === 'admin'}>
      {children}
    </AppShell>
  );
}
