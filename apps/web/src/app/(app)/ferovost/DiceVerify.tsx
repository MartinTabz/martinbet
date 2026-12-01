'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { CheckCircle2, XCircle } from 'lucide-react';
import {
  DICE_SIDE_LABEL,
  diceMultiplierX,
  diceRoll,
  diceWinCount,
  diceWins,
  formatDice,
  formatDiceMultiplier,
  martins,
  sha256Hex,
  type DiceVerify as Data,
} from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';

export function DiceVerify({ id }: { id: number }) {
  const status = useGame((s) => s.status);
  const [data, setData] = useState<Data | null>(null);
  const [checks, setChecks] = useState<{ label: string; ok: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'online') return;
    setError(null);
    request<Data>('dice:verify', { id })
      .then(async (d) => {
        setData(d);
        const hash = await sha256Hex(d.serverSeed);
        const roll = await diceRoll(d.serverSeed, d.clientSeed);
        setChecks([
          { label: 'SHA-256 seedu odpovídá hashi zveřejněnému před hrou', ok: hash === d.seedHash },
          { label: 'Hod přepočítaný v prohlížeči souhlasí', ok: roll === d.roll },
          { label: 'Násobek odpovídá šanci na výhru (99 % / šance)', ok: diceMultiplierX(diceWinCount(d.target, d.side)) === d.multiplierX },
          { label: d.win ? 'Hod je v pásmu výhry' : 'Hod je mimo pásmo výhry', ok: diceWins(roll, d.target, d.side) === d.win },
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
          className={clsx(
            'grid h-9 min-w-16 place-items-center rounded-md px-2 text-sm font-extrabold tabular-nums',
            data.win ? 'bg-green/20 text-green-hi' : 'bg-red/20 text-red-hi',
          )}
        >
          {formatDice(data.roll)}
        </span>
        <p className="font-bold">
          Kostky #{data.id} · {data.player} · {DICE_SIDE_LABEL[data.side].toLowerCase()} {formatDice(data.target)} · {formatDiceMultiplier(data.multiplierX)} · sázka{' '}
          {martins(data.bet)} · <span className={data.win ? 'text-green-hi' : 'text-muted'}>výplata {martins(data.payout)}</span>
        </p>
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
        Hod = HMAC_SHA256(serverSeed, clientSeed) po 8 hex znacích (32 bitů); první číslo pod 4 294 960 000 dá hod (číslo mod 10 000) / 100, tedy 0,00–99,99.
        „Nad“ vyhrává při hodu ≥ hranice, „Pod“ při hodu &lt; hranice.
      </p>
    </div>
  );
}
