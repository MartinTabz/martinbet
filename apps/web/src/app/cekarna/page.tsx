import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Hourglass, Ban } from 'lucide-react';
import { getProfile } from '@/lib/supabase/server';
import { Logo } from '@/components/ui/Logo';
import { Avatar } from '@/components/ui/Avatar';

export const metadata: Metadata = { title: 'Čekárna' };
export const dynamic = 'force-dynamic';

export default async function WaitingPage() {
  const profile = await getProfile();
  if (!profile) redirect('/login');
  if (profile.status === 'active') redirect('/');
  const banned = profile.status === 'banned';

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="card w-full max-w-md p-8 text-center">
        <Logo className="mx-auto h-10" />
        <div className="mx-auto mt-8 grid size-14 place-items-center rounded-full border border-line bg-raised">
          {banned ? <Ban className="size-7 text-red-hi" /> : <Hourglass className="size-7 text-gold" />}
        </div>
        <h1 className="mt-4 text-xl font-bold">{banned ? 'Přístup zablokovaný' : 'Čekáš na schválení'}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {banned
            ? 'Tvůj účet je zablokovaný. Pokud jde o omyl, napiš Martinovi.'
            : 'MartinBet je uzavřený. Napiš Martinovi, ať tě pustí dovnitř, a pak stránku obnov.'}
        </p>
        <div className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold">
          <Avatar src={profile.avatar_url} name={profile.username} className="size-6" />
          {profile.username}
        </div>
        <div className="mt-6 flex gap-2">
          <a href="/cekarna" className="btn-gold flex-1 rounded-lg py-2.5 text-sm">Zkontrolovat znovu</a>
          <form action="/auth/signout" method="post" className="flex-1">
            <button className="btn-ghost w-full rounded-lg py-2.5 text-sm">Odhlásit</button>
          </form>
        </div>
      </div>
    </main>
  );
}
