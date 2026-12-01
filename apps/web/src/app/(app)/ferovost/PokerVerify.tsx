'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { CheckCircle2, ExternalLink, XCircle } from 'lucide-react';
import {
  cardLabel,
  drandRoundTime,
  drandUrl,
  isRed,
  money,
  pokerDeal,
  pokerDeck,
  pokerMessage,
  sha256Hex,
  type Card,
  type PokerVerify as Data,
} from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';

const same = (a: Card[], b: Card[]) => a.length === b.length && a.every((c, i) => c.rank === b[i]!.rank && c.suit === b[i]!.suit);

function CardChip({ c, dim }: { c: Card; dim?: boolean }) {
  return (
    <span className={clsx('rounded-md bg-white px-1.5 py-0.5 text-xs font-extrabold', isRed(c) ? 'text-[#d8343c]' : 'text-[#1b1c22]', dim && 'opacity-40')}>
      {cardLabel(c)}
    </span>
  );
}

export function PokerVerify({ id }: { id: number }) {
  const status = useGame((s) => s.status);
  const [data, setData] = useState<Data | null>(null);
  const [fullBoard, setFullBoard] = useState<Card[]>([]);
  const [checks, setChecks] = useState<{ label: string; ok: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'online') return;
    setError(null);
    setData(null);
    setChecks(null);
    request<Data>('poker:verify', { id })
      .then(async (d) => {
        setData(d);
        const out = [{ label: 'SHA-256 seedu odpovídá hashi zveřejněnému na začátku hry', ok: (await sha256Hex(d.serverSeed)) === d.seedHash }];
        try {
          const res = await fetch(drandUrl(d.drandRound));
          const body = (await res.json()) as { randomness: string };
          out.push({ label: `Náhoda souhlasí s veřejným drand kolem #${d.drandRound}`, ok: body.randomness === d.drandRandomness });
        } catch {
          out.push({ label: 'drand se nepodařilo načíst – zkus odkaz níže', ok: false });
        }
        out.push({ label: `drand kolo #${d.drandRound} vyšlo až po začátku hry`, ok: drandRoundTime(d.drandRound) > Date.parse(d.startedAt) });
        // Shuffle the deck in the browser and deal it the same way the table does.
        const deal = pokerDeal(await pokerDeck(d.serverSeed, d.drandRandomness, d.id), d.players.length);
        setFullBoard(deal.board);
        out.push({
          label: 'Karty hráčů jsou přesně karty z balíčku zamíchaného v prohlížeči (ve stejném pořadí rozdávání)',
          ok: d.players.every((p, i) => same(p.cards, deal.hole[i]!)),
        });
        out.push({
          label: `Board (${d.board.length} ${d.board.length === 1 ? 'karta' : d.board.length < 5 && d.board.length > 0 ? 'karty' : 'karet'}) sedí na balíček`,
          ok: same(d.board, deal.board.slice(0, d.board.length)),
        });
        out.push({
          label: 'Žetony sedí: co hráči do hry přinesli, to si i odnesli (bez rake)',
          ok: d.players.reduce((s, p) => s + p.startStack, 0) === d.players.reduce((s, p) => s + p.endStack, 0),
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
        <p className="font-bold">
          Poker · {data.tableName} · hra #{data.id}
        </p>
        <p className="text-xs text-muted">
          Blindy {money(data.smallBlind, data.currency)} / {money(data.bigBlind, data.currency)} · bank {money(data.pot, data.currency)} ·{' '}
          {new Date(data.finishedAt).toLocaleString('cs-CZ')}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-bg p-3 text-sm">
        <span className="w-20 shrink-0 font-bold text-muted">Board</span>
        <span className="flex flex-wrap gap-1">
          {data.board.map((c, i) => (
            <CardChip key={i} c={c} />
          ))}
          {fullBoard.slice(data.board.length).map((c, i) => (
            <CardChip key={`x${i}`} c={c} dim />
          ))}
        </span>
        {data.board.length < 5 && fullBoard.length > 0 && <span className="text-xs text-dim">(průhledné karty už se nerozdaly)</span>}
      </div>

      <ul className="divide-y divide-line rounded-lg border border-line text-sm">
        {data.players.map((p) => {
          const delta = p.endStack - p.startStack;
          return (
            <li key={p.seat} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
              <span className="w-28 truncate font-bold">
                {p.user}
                {p.seat === data.button && <span className="ml-1 rounded-full bg-white px-1 text-[10px] font-black text-[#1b1c22]">D</span>}
              </span>
              <span className="flex gap-1">
                {p.cards.map((c, i) => (
                  <CardChip key={i} c={c} />
                ))}
              </span>
              <span className="flex-1 text-xs text-muted">{p.folded ? 'složil' : (p.handName ?? '')}</span>
              <span className="text-xs tabular-nums text-dim">
                {money(p.startStack, data.currency)} → {money(p.endStack, data.currency)}
              </span>
              <span className={clsx('w-24 text-right font-bold tabular-nums', delta > 0 ? 'text-green-hi' : delta < 0 ? 'text-red-hi' : 'text-dim')}>
                {delta > 0 ? '+' : delta < 0 ? '−' : ''}
                {money(Math.abs(delta), data.currency)}
              </span>
            </li>
          );
        })}
      </ul>

      <dl className="grid gap-2 text-sm">
        {(
          [
            ['Server seed (odhalený)', data.serverSeed],
            ['Hash seedu (zveřejněný na začátku hry)', data.seedHash],
            [`drand kolo #${data.drandRound}`, data.drandRandomness, drandUrl(data.drandRound)],
            ['Zpráva pro HMAC (+ ":" + k)', pokerMessage(data.drandRandomness, data.id)],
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
              {c.ok ? <CheckCircle2 className="size-4 shrink-0 text-green-hi" /> : <XCircle className="size-4 shrink-0 text-red-hi" />}
              {c.label}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">
        Skutečný balíček 52 karet zamíchaný Fisher–Yatesem: pro i = 51…1 se vybere j = 0…i z 32bitových čísel HMAC_SHA256(serverSeed, zpráva + &quot;:&quot; + k)
        (bez zkreslení). Rozdává se po jedné kartě od hráče vlevo od buttonu, dvě kola; pak burn, flop, burn, turn, burn, river. Po hře je seed veřejný,
        takže jdou dopočítat i složené karty.
      </p>
    </div>
  );
}
