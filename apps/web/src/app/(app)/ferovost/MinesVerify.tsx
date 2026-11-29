'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { CheckCircle2, XCircle } from 'lucide-react';
import { gridSide, martins, minePositions, sha256Hex, type MinesVerify as Data } from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';
import { BombIcon, GemIcon } from '@/components/mines/Icons';

export function MinesVerify({ id }: { id: number }) {
  const status = useGame((s) => s.status);
  const [data, setData] = useState<Data | null>(null);
  const [checks, setChecks] = useState<{ label: string; ok: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'online') return;
    setError(null);
    request<Data>('mines:verify', { id })
      .then(async (d) => {
        setData(d);
        const hash = await sha256Hex(d.serverSeed);
        const pos = await minePositions(d.serverSeed, d.clientSeed, d.mines, d.tiles);
        setChecks([
          { label: 'SHA-256 seedu odpovídá hashi zveřejněnému před hrou', ok: hash === d.seedHash },
          { label: 'Rozmístění min přepočítané v prohlížeči souhlasí', ok: pos.join(',') === d.minePositions.join(',') },
        ]);
      })
      .catch((e) => setError((e as Error).message));
  }, [id, status]);

  if (error) return <p className="text-sm font-semibold text-red-hi">{error}</p>;
  if (!data) return <p className="text-sm text-muted">Načítám…</p>;
  const mines = new Set(data.minePositions);

  return (
    <div className="space-y-4">
      <p className="font-bold">
        Miny #{data.id} · {data.player} · pole {data.tiles} · {data.mines} {data.mines === 1 ? 'mina' : data.mines < 5 ? 'miny' : 'min'} ·{' '}
        {data.status === 'cashed' ? <span className="text-green-hi">výhra {martins(data.payout)}</span> : <span className="text-red-hi">mina</span>}
      </p>
      <div className="grid max-w-72 gap-1" style={{ gridTemplateColumns: `repeat(${gridSide(data.tiles)}, minmax(0, 1fr))` }}>
        {Array.from({ length: data.tiles }, (_, t) => (
          <div
            key={t}
            className={clsx(
              'grid aspect-square place-items-center rounded-md bg-raised',
              data.revealed.includes(t) && 'ring-1 ring-green/60',
              mines.has(t) && data.status === 'busted' && !data.revealed.includes(t) && 'ring-0',
            )}
          >
            {mines.has(t) ? <BombIcon className="w-[62%] drop-shadow-none" /> : <GemIcon className={clsx('w-[55%] drop-shadow-none', !data.revealed.includes(t) && 'opacity-30')} />}
          </div>
        ))}
      </div>
      <dl className="grid gap-2 text-sm">
        {[
          ['Server seed (odhalený)', data.serverSeed],
          ['Hash seedu (zveřejněný před hrou)', data.seedHash],
          ['Client seed (z tvého prohlížeče)', data.clientSeed],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-line bg-bg p-3">
            <dt className="text-xs font-semibold text-muted">{k}</dt>
            <dd className="mt-1 break-all font-mono text-xs">{v}</dd>
          </div>
        ))}
      </dl>
      {checks && (
        <ul className="space-y-1.5">
          {checks.map((c) => (
            <li key={c.label} className="flex items-center gap-2 text-sm font-semibold">
              {c.ok ? <CheckCircle2 className="size-4 text-green-hi" /> : <XCircle className="size-4 text-red-hi" />}
              {c.label}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">
        Miny = Fisher–Yates zamíchání políček, náhodná čísla z HMAC_SHA256(serverSeed, clientSeed + &quot;:&quot; + i).
      </p>
    </div>
  );
}
