'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { cardFromIndex, cardLabel, cardSequence, isRed, martins, sha256Hex, type BjVerify as Data } from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';

export function BjVerify({ id }: { id: number }) {
  const status = useGame((s) => s.status);
  const [data, setData] = useState<Data | null>(null);
  const [checks, setChecks] = useState<{ label: string; ok: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'online') return;
    setError(null);
    request<Data>('bj:verify', { id })
      .then(async (d) => {
        setData(d);
        const hash = await sha256Hex(d.serverSeed);
        const cards = (await cardSequence(d.serverSeed, d.clientSeed, d.drawn)).map(cardFromIndex);
        setChecks([
          { label: 'SHA-256 seedu odpovídá hashi zveřejněnému před hrou', ok: hash === d.seedHash },
          { label: 'Karty přepočítané v prohlížeči souhlasí', ok: cards.map(cardLabel).join() === d.cards.map(cardLabel).join() },
        ]);
      })
      .catch((e) => setError((e as Error).message));
  }, [id, status]);

  if (error) return <p className="text-sm font-semibold text-red-hi">{error}</p>;
  if (!data) return <p className="text-sm text-muted">Načítám…</p>;

  return (
    <div className="space-y-4">
      <p className="font-bold">
        Blackjack #{data.id} · {data.player} · vsazeno {martins(data.totalBet)} · vyplaceno {martins(data.payout)}
      </p>
      <div>
        <p className="mb-1.5 text-xs font-semibold text-muted">Karty v pořadí, jak se rozdávaly (hráč, dealer, hráč, skrytá karta dealera, pak další tahy)</p>
        <div className="flex flex-wrap gap-1.5">
          {data.cards.map((c, i) => (
            <span key={i} className={`rounded-md bg-white px-2 py-1 text-sm font-extrabold ${isRed(c) ? 'text-[#d8343c]' : 'text-[#1b1c22]'}`}>
              {cardLabel(c)}
            </span>
          ))}
        </div>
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
      <p className="text-xs text-muted">Nekonečný balíček: karta n = floor(číslo n × 52), čísla z HMAC_SHA256(serverSeed, clientSeed + &quot;:&quot; + i).</p>
    </div>
  );
}
