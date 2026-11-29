'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { PLINKO_RISK_LABEL, formatPlinko, martins, plinkoMultiplier100, plinkoPath, sha256Hex, type PlinkoVerify as Data } from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';
import { slotStyle } from '@/components/plinko/Board';

export function PlinkoVerify({ id }: { id: number }) {
  const status = useGame((s) => s.status);
  const [data, setData] = useState<Data | null>(null);
  const [checks, setChecks] = useState<{ label: string; ok: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'online') return;
    setError(null);
    request<Data>('plinko:verify', { id })
      .then(async (d) => {
        setData(d);
        const hash = await sha256Hex(d.serverSeed);
        const path = await plinkoPath(d.serverSeed, d.clientSeed, d.rows);
        const slot = path.reduce((a, b) => a + b, 0);
        setChecks([
          { label: 'SHA-256 seedu odpovídá hashi zveřejněnému před hrou', ok: hash === d.seedHash },
          { label: 'Dráha kuličky přepočítaná v prohlížeči souhlasí', ok: path.join('') === d.path.join('') && slot === d.slot },
          { label: 'Násobek odpovídá tabulce', ok: plinkoMultiplier100(d.risk, d.rows, slot) === Math.round(d.multiplier * 100) },
        ]);
      })
      .catch((e) => setError((e as Error).message));
  }, [id, status]);

  if (error) return <p className="text-sm font-semibold text-red-hi">{error}</p>;
  if (!data) return <p className="text-sm text-muted">Načítám…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className="grid h-9 min-w-16 place-items-center rounded-md px-2 text-sm font-extrabold tabular-nums"
          style={slotStyle(data.risk, Math.abs(data.slot - data.rows / 2) / (data.rows / 2))}
        >
          {formatPlinko(data.multiplier)}
        </span>
        <p className="font-bold">
          Plinko #{data.id} · {data.player} · riziko {PLINKO_RISK_LABEL[data.risk].toLowerCase()} · {data.rows} řad · sázka {martins(data.bet)} ·{' '}
          <span className={data.payout >= data.bet ? 'text-green-hi' : 'text-muted'}>výplata {martins(data.payout)}</span>
        </p>
      </div>
      <p className="flex flex-wrap items-center gap-x-1 text-lg font-bold leading-none" aria-label="Dráha kuličky">
        {data.path.map((d, i) => (
          <span key={i} className={d ? 'text-gold' : 'text-muted'}>
            {d ? '→' : '←'}
          </span>
        ))}
        <span className="ml-2 text-xs font-semibold text-dim">
          přihrádka {data.slot + 1} z {data.rows + 1}
        </span>
      </p>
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
        Dráha = HMAC_SHA256(serverSeed, clientSeed); bajt i rozhoduje řadu i: pod 128 doleva, jinak doprava. Přihrádka = počet odrazů doprava.
      </p>
    </div>
  );
}
