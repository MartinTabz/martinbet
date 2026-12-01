import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getProfile } from '@/lib/supabase/server';
import { Admin } from './Admin';
import { Allowlist } from './Allowlist';

export const metadata: Metadata = { title: 'Admin' };

export default async function AdminPage() {
  const profile = await getProfile();
  if (profile?.role !== 'admin') redirect('/');
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Admin</h1>
        <p className="mt-1 text-sm text-muted">Schvalování kámošů a správa Martinů a Kč.</p>
      </div>
      <Admin selfId={profile.id} />
      <Allowlist />
    </div>
  );
}
