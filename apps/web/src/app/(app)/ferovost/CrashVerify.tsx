'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { CheckCircle2, ExternalLink, XCircle } from 'lucide-react';
import { computeCrash, crashMessage, drandUrl, formatCrash, martins, sha256Hex, type CrashVerify as Data } from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';
import { crashTone } from '@/components/crash/CrashHistory';

export function CrashVerify({ id }: { id: number }) {
  const status = useGame((s) => s.status);
  const [data, setData] = useState<Data | null>(null);
  const [checks, setChecks] = useState<{ label: string; ok: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'online') return;
    setError(null);
    setData(null);
    setChecks(null);
    request<Data>('crash:verify', { id })
      .then(async (d) => {
        setData(d);
        const out = [{ label: 'SHA-256 seedu odpovídá hashi zveřejněnému před kolem', ok: (await sha256Hex(d.serverSeed)) === d.seedHash }];
        try {
          const res = await fetch(drandUrl(d.drandRound));
          const body = (await res.json()) as { randomness: string };
          out.push({ label: `Náhoda souhlasí s veřejným drand kolem #${d.drandRound}`, ok: body.randomness === d.drandRandomness });
        } catch {
          out.push({ label: 'drand se nepodařilo načíst – zkus odkaz výše', ok: false });
        }
        const { x100 } = await computeCrash(d.serverSeed, d.drandRandomness, d.id);
        out.push({ label: `Přepočet v prohlížeči: ${formatCrash(x100)}`, ok: x100 === d.crash });
        setChecks(out);
      })
      .catch((e) => setError((e as Error).message));
  }, [id, status]);

  if (error) return <p className="text-sm font-semibold text-red-hi">{error}</p>;
  if (!data) return <p className="text-sm text-muted">Načítám…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className={clsx('rounded-md border px-2.5 py-1.5 text-sm font-extrabold tabular-nums', crashTone(data.crash))}>{formatCrash(data.crash)}</span>
        <div>
          <p className="font-bold">
            Crash #{data.id}: spadlo na {formatCrash(data.crash)}
          </p>
          <p className="text-xs text-muted">{new Date(data.finishedAt).toLocaleString('cs-CZ')}</p>
        </div>
      </div>
      <dl className="grid gap-2 text-sm">
        {(
          [
            ['Server seed (odhalený)', data.serverSeed],
            ['Hash seedu (zveřejněný před kolem)', data.seedHash],
            [`drand kolo #${data.drandRound}`, data.drandRandomness, drandUrl(data.drandRound)],
            ['Zpráva pro HMAC', crashMessage(data.drandRandomness, data.id)],
          ] as [string, string, string?][]
        ).map(([k, v, href]) => (
          <div key={k} className="rounded-lg border border-line bg-bg p-3">
            <dt className="flex items-center gap-1 text-xs font-semibold text-muted">
              {k}
              {href && (
                <a href={href} target="_blank" rel="noreferrer" className="text-gold hover:text-gold-hi" aria-label="Otevřít na drand.sh">
                  <ExternalLink className="size-3.5" />
                </a>
              )}
            </dt>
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
      {data.bets.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Sázky v kole</h3>
          <ul className="divide-y divide-line rounded-lg border border-line text-sm">
            {data.bets.map((b, i) => (
              <li key={i} className="flex items-center gap-3 px-3 py-2">
                <span className="flex-1 truncate font-semibold">{b.user}</span>
                <span className="text-muted">{martins(b.amount)}</span>
                <span className="w-16 text-right font-bold tabular-nums text-muted">{b.cashout ? formatCrash(b.cashout) : '–'}</span>
                <span className={clsx('w-28 text-right font-bold', b.payout > 0 ? 'text-green-hi' : 'text-dim')}>
                  {b.payout > 0 ? `+${martins(b.payout)}` : '—'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted">
        hash = HMAC_SHA256(serverSeed, drandRandomness + &quot;-&quot; + čísloKola); h = prvních 52 bitů hashe; crash = ⌊99 · 2⁵² / (2⁵² − h)⌋ / 100,
        nejméně 1,00× a nejvýš 10 000×. Šance, že to vydrží aspoň do násobku m, je 99 % / m.
      </p>
    </div>
  );
}
