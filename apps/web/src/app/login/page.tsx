import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getProfile } from '@/lib/supabase/server';
import { Logo } from '@/components/ui/Logo';
import { DiscordButton } from './DiscordButton';

export const metadata: Metadata = { title: 'Přihlášení' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ chyba?: string }> }) {
  const profile = await getProfile();
  if (profile) redirect(profile.status === 'active' ? '/' : '/cekarna');
  const { chyba } = await searchParams;

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_0%,rgb(245_184_46/0.14),transparent_70%)]" />
      <div className="card relative w-full max-w-sm p-8 text-center shadow-2xl">
        <Logo className="mx-auto h-12" />
        <p className="mt-6 text-sm leading-relaxed text-muted">
          Soukromé kasíno pro kámoše. Hraje se o&nbsp;Martiny.
          <br />
          Po prvním přihlášení tě musí Martin schválit.
        </p>
        <DiscordButton />
        {chyba && <p className="mt-4 text-sm font-semibold text-red-hi">Přihlášení se nepovedlo, zkus to znovu.</p>}
      </div>
    </main>
  );
}
