'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import clsx from 'clsx';
import { CheckCircle2, XCircle, ExternalLink, Search } from 'lucide-react';
import { computeRoll, drandUrl, sha256Hex, martins, type ChainInfo, type Color, type FairRound } from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';
import { DOT } from '@/components/roulette/History';
import { MinesVerify } from './MinesVerify';
import { BjVerify } from './BjVerify';
import { PlinkoVerify } from './PlinkoVerify';
import { DiceVerify } from './DiceVerify';
import { CrashVerify } from './CrashVerify';
import { BjtVerify } from './BjtVerify';
import { PokerVerify } from './PokerVerify';

const COLOR_NAME: Record<Color, string> = { red: 'červená', black: 'černá', green: 'zelená' };

interface Check {
  label: string;
  ok: boolean;
  detail?: string;
}

export function Fairness() {
  const params = useSearchParams();
  const router = useRouter();
  const status = useGame((s) => s.status);
  const lastId = useGame((s) => s.history.at(-1)?.id);
  const [chains, setChains] = useState<ChainInfo[]>([]);
  const [query, setQuery] = useState(params.get('kolo') ?? '');
  const [round, setRound] = useState<FairRound | null>(null);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'online') return;
    request<ChainInfo[]>('fair:chains').then(setChains, () => {});
  }, [status]);

  useEffect(() => {
    const id = Number(params.get('kolo'));
    if (status !== 'online' || !id) return;
    setQuery(String(id));
    setError(null);
    setChecks(null);
    request<FairRound>('fair:round', { id })
      .then(async (r) => {
        setRound(r);
        setChecks(await verify(r));
      })
      .catch((e) => {
        setRound(null);
        setError((e as Error).message);
      });
  }, [params, status]);

  const minesId = Number(params.get('mines'));
  const bjId = Number(params.get('blackjack'));
  const plinkoId = Number(params.get('plinko'));
  const diceId = Number(params.get('kostky'));
  const crashId = Number(params.get('crash'));
  const bjtId = Number(params.get('bjstul'));
  const pokerId = Number(params.get('poker'));

  return (
    <div className="space-y-5">
      {pokerId > 0 && (
        <div className="card p-5 sm:p-6">
          <h2 className="mb-3 text-lg font-bold">Ověřit hru pokeru</h2>
          <PokerVerify id={pokerId} />
        </div>
      )}
      {bjtId > 0 && (
        <div className="card p-5 sm:p-6">
          <h2 className="mb-3 text-lg font-bold">Ověřit kolo u blackjackového stolu</h2>
          <BjtVerify id={bjtId} />
        </div>
      )}
      {crashId > 0 && (
        <div className="card p-5 sm:p-6">
          <h2 className="mb-3 text-lg font-bold">Ověřit kolo Crash</h2>
          <CrashVerify id={crashId} />
        </div>
      )}
      {diceId > 0 && (
        <div className="card p-5 sm:p-6">
          <h2 className="mb-3 text-lg font-bold">Ověřit hru Kostky</h2>
          <DiceVerify id={diceId} />
        </div>
      )}
      {plinkoId > 0 && (
        <div className="card p-5 sm:p-6">
          <h2 className="mb-3 text-lg font-bold">Ověřit hru Plinko</h2>
          <PlinkoVerify id={plinkoId} />
        </div>
      )}
      {bjId > 0 && (
        <div className="card p-5 sm:p-6">
          <h2 className="mb-3 text-lg font-bold">Ověřit hru Blackjack</h2>
          <BjVerify id={bjId} />
        </div>
      )}
      {minesId > 0 && (
        <div className="card p-5 sm:p-6">
          <h2 className="mb-3 text-lg font-bold">Ověřit hru Miny</h2>
          <MinesVerify id={minesId} />
        </div>
      )}
      <div className="card p-5 sm:p-6">
        <h2 className="text-lg font-bold">Ověřit kolo rulety</h2>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (query) router.replace(`/ferovost?kolo=${encodeURIComponent(query.replace(/\D/g, ''))}`);
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            inputMode="numeric"
            placeholder={lastId ? `Číslo kola, např. ${lastId}` : 'Číslo kola'}
            className="h-11 flex-1 rounded-lg border border-line bg-bg px-3 font-semibold outline-none focus:border-gold/60"
          />
          <button className="btn-gold flex h-11 items-center gap-2 rounded-lg px-4 text-sm">
            <Search className="size-4" /> Ověřit
          </button>
        </form>
        {error && <p className="mt-3 text-sm font-semibold text-red-hi">{error}</p>}

        {round && (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3">
              <span className={clsx('grid size-10 place-items-center rounded-full text-sm font-extrabold text-white', DOT[round.color])}>{round.number}</span>
              <div>
                <p className="font-bold">
                  Kolo #{round.id}: padlo {round.number} ({COLOR_NAME[round.color]})
                </p>
                <p className="text-xs text-muted">{new Date(round.finishedAt).toLocaleString('cs-CZ')}</p>
              </div>
            </div>

            <dl className="grid gap-2 text-sm">
              <Field label="Server seed (odhalený)" value={round.serverSeed} />
              <Field label="Hash seedu (zveřejněný před kolem)" value={round.seedHash} />
              <Field
                label={`drand kolo #${round.drandRound}`}
                value={round.drandRandomness}
                href={drandUrl(round.drandRound)}
              />
              <Field label="Zpráva pro HMAC" value={`${round.drandRandomness}-${round.id}`} />
            </dl>

            {checks && (
              <ul className="space-y-1.5">
                {checks.map((c) => (
                  <li key={c.label} className="flex items-start gap-2 text-sm">
                    {c.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-hi" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-red-hi" />}
                    <span>
                      <span className="font-semibold">{c.label}</span>
                      {c.detail && <span className="text-muted"> – {c.detail}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {round.bets.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Sázky v kole</h3>
                <ul className="divide-y divide-line rounded-lg border border-line text-sm">
                  {round.bets.map((b, i) => (
                    <li key={i} className="flex items-center gap-3 px-3 py-2">
                      <span className={clsx('size-3 rounded-full', DOT[b.color])} />
                      <span className="flex-1 truncate font-semibold">{b.user}</span>
                      <span className="text-muted">{martins(b.amount)}</span>
                      <span className={clsx('w-28 text-right font-bold', b.payout > 0 ? 'text-green-hi' : 'text-dim')}>
                        {b.payout > 0 ? `+${martins(b.payout)}` : '—'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card space-y-3 p-5 text-sm leading-relaxed text-muted sm:p-6">
        <h2 className="text-lg font-bold text-fg">Jak to funguje</h2>
        <p>
          Ruleta i Crash používají stejný princip (každá hra má vlastní řetěz seedů). Výsledek nezávisí na <code className="text-fg">Math.random()</code> a nemůže ho ovlivnit nikdo – ani Martin. Skládá se ze dvou částí,
          které dohromady nikdo nezná předem:
        </p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            <span className="font-semibold text-fg">Server seed</span> z řetězu SHA-256 hashů vygenerovaného kryptografickým generátorem. Seedy se
            používají odzadu, takže hash každého seedu je zveřejněný ještě před kolem (a je to zároveň seed předchozího kola). Konec řetězu je
            zveřejněný níže – pořadí všech seedů je tak zamčené dopředu.
          </li>
          <li>
            <span className="font-semibold text-fg">Veřejná náhoda z drand</span> (League of Entropy – Cloudflare, Protocol Labs, univerzity…).
            Při startu odpočtu se určí číslo drand kola, které vyjde až <em>po</em> uzavření sázek.
          </li>
        </ol>
        <p className="rounded-lg border border-line bg-bg p-3 font-mono text-xs text-fg">
          hash = HMAC_SHA256(klíč = serverSeed, zpráva = drandRandomness + &quot;-&quot; + čísloKola)
          <br />
          číslo = prvních 52 bitů hashe mod 15 (bez zkreslení) → 0 zelená, 1–7 červená, 8–14 černá
        </p>
        <p>Ověření výše probíhá přímo ve tvém prohlížeči, stejným kódem, jaký používá server.</p>
      </div>

      <div className="card p-5 sm:p-6">
        <h2 className="text-lg font-bold">Řetězy seedů</h2>
        <ul className="mt-3 space-y-2">
          {chains.map((c) => (
            <li key={c.id} className="rounded-lg border border-line bg-bg p-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold text-muted">
                <span>Řetěz #{c.id} · {c.game === 'crash' ? 'Crash' : c.game === 'blackjack' ? 'Blackjack stůl' : c.game === 'poker' ? (c.room ? `Poker · ${c.room}` : 'Poker') : 'Ruleta'} · vytvořen {new Date(c.createdAt).toLocaleDateString('cs-CZ')}</span>
                <span>
                  použito {c.used.toLocaleString('cs-CZ')} / {c.length.toLocaleString('cs-CZ')}
                </span>
              </div>
              <p className="mt-1 break-all font-mono text-xs text-fg">{c.terminalHash}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Field({ label, value, href }: { label: string; value: string; href?: string }) {
  return (
    <div className="rounded-lg border border-line bg-bg p-3">
      <dt className="flex items-center gap-1 text-xs font-semibold text-muted">
        {label}
        {href && (
          <a href={href} target="_blank" rel="noreferrer" className="text-gold hover:text-gold-hi" aria-label="Otevřít na drand.sh">
            <ExternalLink className="size-3.5" />
          </a>
        )}
      </dt>
      <dd className="mt-1 break-all font-mono text-xs text-fg">{value}</dd>
    </div>
  );
}

async function verify(r: FairRound): Promise<Check[]> {
  const checks: Check[] = [];
  const hash = await sha256Hex(r.serverSeed);
  checks.push({ label: 'SHA-256 seedu odpovídá hashi zveřejněnému před kolem', ok: hash === r.seedHash });

  try {
    const res = await fetch(drandUrl(r.drandRound));
    const body = (await res.json()) as { randomness: string };
    checks.push({ label: `Náhoda souhlasí s veřejným drand kolem #${r.drandRound}`, ok: body.randomness === r.drandRandomness });
  } catch {
    checks.push({ label: 'drand se nepodařilo načíst', ok: false, detail: 'zkus odkaz výše' });
  }

  const roll = await computeRoll(r.serverSeed, r.drandRandomness, r.id);
  checks.push({
    label: 'Přepočet výsledku v prohlížeči',
    ok: roll.number === r.number,
    detail: `vyšlo ${roll.number} (${COLOR_NAME[roll.color]})`,
  });
  return checks;
}
