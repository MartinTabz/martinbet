# Blackjack stůl (multiplayer) – plán

Nová hra vedle stávajícího blackjacku pro jednoho hráče (ten zůstává beze změny).
Stránka `/blackjack-stul`, v menu „Blackjack stůl“.

## Pravidla stolu

- **Jeden stůl, 3 místa.** Kdo přijde na stránku, vidí celý stůl (i bez sezení – divák).
  Na volné místo si může sednout; jeden hráč smí obsadit **nejvýš 2 místa** (hraje 2 ruce).
- **Všechno je veřejné:** sázky, karty, akce („Karta“, „Stát“, „Zdvojit“, „Rozdělit“, „Pojištění“),
  časovač i výsledky ostatních hráčů vidí všichni u stolu i diváci.
- **Kola.** Kolo začne první sázkou. Od ní běží **10 s na sázky** pro ostatní u stolu.
  Kdo si sedne během rozehraného kola, čeká na další. Do kola se dostane jen místo, na kterém je sázka.
- **Rozdání:** zleva doprava (místo 1 → 3) po jedné kartě, pak dealer (lícem nahoru), druhé kolo, dealer skrytá.
- **Pojištění:** když dealer ukazuje eso, všichni s rukou mají 10 s na rozhodnutí (vyprší = bez pojištění).
  Stojí polovinu sázky, vyplácí 2 : 1. Vedlejší sázky nejsou.
- **Dealer nahlíží** (eso / desítka): má-li blackjack, kolo hned končí.
- **Tahy hráčů:** postupně místo po místě, ruka po ruce. Na každé rozhodnutí **10 s**, jinak se automaticky zvolí **Stát**.
- Stejná pravidla jako u stávajícího blackjacku: nekonečný balíček, blackjack 3 : 2, dealer stojí na všech 17,
  zdvojení na prvních dvou kartách, jedno rozdělení stejných hodnot, rozdělená esa dostanou jen jednu kartu.
- **Opouštění místa:** bez sázky v kole hned, se sázkou až po dohrání kola.
  Kdo se odpojí, uvolní místo po 20 s (po dohrání kola, má-li sázku). Kdo 3 odehraná kola po sobě nevsadí, je ze stolu zvednut.
- Limity sázky jako všude: 1 – 100 000 Martinů na místo.

## Férovost (provably fair)

Jako ruleta a crash: **vlastní hash řetěz** (`seed_chains.game = 'blackjack'`) + **drand**.
Hash server seedu se zveřejní při startu kola; po uzavření sázek se zvolí drand kolo, které ještě nevyšlo.

```
karta n = floor(f(n) × 52), f(n) z HMAC_SHA256(serverSeed, `${drandRandomness}-${roundId}:${i}`)
```

Karty se berou v pořadí rozdávání a tahů. Na `/ferovost?bjstul=ID` jde kolo přepočítat v prohlížeči.

## Architektura

| Část | Soubor | Co |
|---|---|---|
| shared | `packages/shared/src/bjtable.ts` | typy pohledu na stůl, časování, dostupné akce, karty kola, vyhodnocení ruky |
| DB | `supabase/migrations/20261201010000_blackjack_table.sql` | `blackjack_rounds`, `blackjack_bets`, `seed_chains.game` + `'blackjack'` |
| server | `apps/game/src/bjtable.ts` | stůl: místa, stavový automat kola, časovače, peníze, zotavení po pádu, ověření |
| server | `apps/game/src/index.ts` | socket události `bjt:*`, místnost `bjt` |
| web | `apps/web/src/lib/game/bjtable.ts` | zustand store + akce |
| web | `apps/web/src/components/bjtable/*` | stůl, místa, ovládání, časovač |
| web | `/blackjack-stul`, `/ferovost?bjstul=`, profil, menu, `/dev-preview/blackjack-stul` | |

**Stavový automat kola (server):**

```
idle ─první sázka─► betting (10 s) ─► locked (čeká na drand) ─► dealing ─► [insurance 10 s]
  ▲                                                                           │ peek
  └──── settled (4,5 s výsledky) ◄── dealer ◄── playing (10 s na rozhodnutí) ◄┘
```

Server po každé změně pošle do místnosti `bjt` celý pohled na stůl (je malý). Karty rozdává server
postupně s pauzami, takže všichni vidí rozdávání synchronně. Časovače jsou `deadline` v serverovém čase.

**Peníze** (jako crash): sázka = jeden SQL příkaz (zůstatek + řádek sázky + ledger). Zdvojení / rozdělení /
pojištění = jeden příkaz. Výplata celého kola v jedné transakci. Ledger `ref = 'bjstul:<kolo>'`.
Když server spadne nebo drand nedorazí, rozehrané kolo se **vrátí** (všechny vklady včetně zdvojení a pojištění).

## Testy

- shared (vitest): karty kola, vyhodnocení rukou, dostupné akce.
- herní server (vitest): simulace celého stolu s falešnou DB a drand – sázky, časovač, auto-stát, pojištění,
  rozdělení, 2 místa jednoho hráče, odchod, vrácení při chybě, součet peněz sedí.
- UI: `/dev-preview/blackjack-stul` (bez přihlášení), kontrola v prohlížeči i na mobilní šířce.

## Nasazení (až po odsouhlasení)

1. `psql "$DATABASE_URL" -1 -f supabase/migrations/20261201010000_blackjack_table.sql`
2. `pnpm deploy:game`
3. `git push origin main` (web)
