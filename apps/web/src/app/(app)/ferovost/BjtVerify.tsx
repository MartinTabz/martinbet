'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { CheckCircle2, ExternalLink, XCircle } from 'lucide-react';
import {
  bjtCardSequence,
  bjtDealtCards,
  bjtMessage,
  cardFromIndex,
  cardLabel,
  drandRoundTime,
  drandUrl,
  handLabel,
  isRed,
  martins,
  sameCards,
  sha256Hex,
  type BjtVerify as Data,
  type Card,
} from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';

const RESULT: Record<string, string> = { blackjack: 'blackjack', win: 'výhra', push: 'remíza', lose: 'prohra', bust: 'přes 21' };

function CardChip({ c }: { c: Card }) {
  return <span className={clsx('rounded-md bg-white px-1.5 py-0.5 text-xs font-extrabold', isRed(c) ? 'text-[#d8343c]' : 'text-[#1b1c22]')}>{cardLabel(c)}</span>;
}

export function BjtVerify({ id }: { id: number }) {
  const status = useGame((s) => s.status);
  const [data, setData] = useState<Data | null>(null);
  const [checks, setChecks] = useState<{ label: string; ok: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'online') return;
    setError(null);
    setData(null);
    setChecks(null);
    request<Data>('bjt:verify', { id })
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
        out.push({
          label: `drand kolo #${d.drandRound} vyšlo až po poslední sázce`,
          ok: drandRoundTime(d.drandRound) > Date.parse(d.lastBetAt),
        });
        // Replay the round: the cards on the table, in the order they were dealt, must be exactly the
        // cards computed from the seeds.
        const dealt = bjtDealtCards(d.seats, d.dealer);
        const cards = dealt ? (await bjtCardSequence(d.serverSeed, d.drandRandomness, d.id, dealt.length)).map(cardFromIndex) : [];
        out.push({
          label: 'Karty na stole jsou přesně karty přepočítané v prohlížeči, ve stejném pořadí',
          ok: !!dealt && dealt.length === d.drawn && sameCards(dealt, cards),
        });
        setChecks(out);
      })
      .catch((e) => setError((e as Error).message));
  }, [id, status]);

  if (error) return <p className="text-sm font-semibold text-red-hi">{error}</p>;
  if (!data) return <p className="text-sm text-muted">Načítám…</p>;

  return (
    <div className="space-y-4">
      <div>
        <p className="font-bold">Blackjack stůl · kolo #{data.id}</p>
        <p className="text-xs text-muted">{new Date(data.finishedAt).toLocaleString('cs-CZ')}</p>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-bg p-3 text-sm">
          <span className="w-24 shrink-0 font-bold text-muted">Dealer</span>
          <span className="flex flex-wrap gap-1">
            {data.dealer.map((c, i) => (
              <CardChip key={i} c={c} />
            ))}
          </span>
          <span className="font-bold tabular-nums">{handLabel(data.dealer)}</span>
        </div>
        {data.seats.map((s) => (
          <div key={s.seat} className="space-y-1.5 rounded-lg border border-line bg-bg p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">
                Místo {s.seat + 1} · {s.user}
              </span>
              <span className="text-xs text-muted">
                vsazeno {martins(s.totalBet)}
                {s.insurance > 0 && ` (pojištění ${martins(s.insurance)})`} ·{' '}
                <span className={clsx('font-bold', s.payout > s.totalBet ? 'text-green-hi' : s.payout < s.totalBet ? 'text-red-hi' : 'text-fg')}>
                  vyplaceno {martins(s.payout)}
                </span>
              </span>
            </div>
            {s.hands.map((h, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="flex flex-wrap gap-1">
                  {h.cards.map((c, j) => (
                    <CardChip key={j} c={c} />
                  ))}
                </span>
                <span className="text-xs font-semibold text-muted">
                  {handLabel(h.cards)} · {h.result ? RESULT[h.result] : '—'} · {martins(h.bet)}
                  {h.doubled && ' (zdvojeno)'}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div>
        <p className="mb-1.5 text-xs font-semibold text-muted">
          Všechny karty kola v pořadí, jak šly na stůl (místa zleva, dealer, místa, skrytá karta dealera, pak další tahy)
        </p>
        <div className="flex flex-wrap gap-1.5">
          {data.cards.map((c, i) => (
            <CardChip key={i} c={c} />
          ))}
        </div>
      </div>

      <dl className="grid gap-2 text-sm">
        {(
          [
            ['Server seed (odhalený)', data.serverSeed],
            ['Hash seedu (zveřejněný před kolem)', data.seedHash],
            [`drand kolo #${data.drandRound}`, data.drandRandomness, drandUrl(data.drandRound)],
            ['Zpráva pro HMAC (+ ":" + i)', bjtMessage(data.drandRandomness, data.id)],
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
      <p className="text-xs text-muted">
        Nekonečný balíček: karta n = floor(číslo n × 52), čísla z HMAC_SHA256(serverSeed, zpráva + &quot;:&quot; + i), 8 čísel z každého hashe.
      </p>
    </div>
  );
}
