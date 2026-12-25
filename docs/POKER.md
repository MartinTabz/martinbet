# Kč + Texas Hold'em poker – plán

## 1. Druhá měna „Kč“

- Nový zůstatek `profiles.balance_czk` (bigint v haléřích, ≥ 0), vedle Martinů (`balance`).
- **Dobít si ji hráč nemůže** – vklad (`/vklad`) dál připisuje jen Martiny. Kč přidává / odebírá jen admin
  v `/admin` (stejně jako Martiny, druhé pole u uživatele).
- **Kasinové hry Kč nepoužijí**: ruleta, crash, miny, blackjack, blackjack stůl a plinko sahají jen na `balance`.
  Kč jde použít jen na PvP hry – teď poker (místnost o Kč).
- Účetní kniha `ledger` dostane sloupec `currency` (`martin` / `czk`) a důvody `buyin` / `cashout`
  (peníze na stůl / ze stolu). `balance_after` je zůstatek v měně řádku.
- Vzhled: **stříbrná** mince s „Kč“ a stříbrné částky. V horní liště je vedle Martinů stříbrný zůstatek Kč
  (jen když ho hráč má > 0, aby nezabíral místo těm, kdo Kč nemají). Profil ukazuje oba zůstatky a měnu u pohybů.

## 2. Poker – pravidla

- **No-Limit Texas Hold'em, cash game**, bez ante, **bez rake** (kasíno si nic nebere – hrají kámoši mezi sebou).
- Žetony u stolu = peníze místnosti (Martiny nebo Kč, 1:1). Nejmenší jednotka 0,01.
- Standardní pravidla: button se posouvá, small/big blind, heads-up (2 hráči) button = small blind a preflop hraje první;
  minimální raise = poslední plný raise (aspoň big blind); all-in pod minimálním raisem **neotevře** sázení hráčům,
  kteří už jednali; vedlejší banky (side pots); nedorovnaná sázka se vrací; dělení banku při shodě, lichý haléř
  dostane první vítěz vlevo od buttonu; burn karta před flopem, turnem a riverem.
- Showdown: zbylé ruce se ukážou automaticky. Když všichni složí, vítěz karty neukazuje.
- Když jsou všichni (kromě nejvýš jednoho) all-in, dorozdá se board s pauzami.
- **Čas na rozhodnutí** (nastavuje admin, výchozí 20 s). Po vypršení: check, jinak fold – a hráč přejde do **pauzy**
  (sit out), aby stůl nečekal každou hru. Z pauzy se vrátí tlačítkem.
- Nový hráč dostane karty od další hry (bez dorovnávání blindů).
- Odpojený hráč (žádná otevřená karta místnosti) nedostává nové hry. Kdo je v pauze / pryč **10 minut**,
  je zvednut od stolu a žetony se mu vrátí na účet.
- **Vstát** od stolu: mimo hru hned (žetony zpět na účet), v rozehrané hře se jeho ruka složí, až na něj přijde řada,
  a žetony se vrátí po skončení hry.
- **Dokoupit** žetony jde mezi hrami až do maximálního buy-inu. Kdo přijde o všechno, zůstane sedět
  s možností dokoupit nebo vstát.
- Jeden hráč = jedno místo u stolu. U různých stolů sedět může.

## 3. Místnosti

- Zakládá je **jen admin** (na `/poker` tlačítko „Nová místnost“, vidí ho jen admin):
  název, měna (**Martiny / Kč**), small blind, big blind, minimální a maximální buy-in, počet míst (2–9, výchozí 6),
  čas na rozhodnutí (10–60 s).
- Admin může místnost **zavřít**: rozehraná hra se dohraje, všem se žetony vrátí na účet a místnost zmizí.
  (Změna blindů = zavřít a založit novou.)

## 4. Stránky

### `/poker` (lobby, v normálním layoutu se sidebarem)
- 1 místnost → jeden velký box přes většinu obrazovky (stůl s místy, blindy, buy-in, měna, kdo sedí).
- 2 místnosti → dva velké boxy vedle sebe; 3 → tři sloupce; víc → mřížka (na mobilu pod sebou).
- Box ukazuje živě obsazená místa, stav („Hraje se“ / „Čeká na hráče“) a měnu (zlatá Martiny / stříbrná Kč).
- Klik → `/poker/[id]`.

### `/poker/[id]` (celá obrazovka, bez sidebaru)
- Vlevo nahoře **menší logo** (odkaz zpět na lobby), vedle název místnosti, blindy a zůstatek v měně místnosti.
- Vpravo nahoře / vpravo **chat jen této místnosti** (na mobilu se otevírá tlačítkem).
- Uprostřed **oválný stůl** s místy, board, bank, dealer button, blindy, žetony před hráči, časovač u hráče na tahu.
- Po příchodu člověk **jen přihlíží**. Na volném místě je „Sednout si“ → **dialog s buy-inem**
  (posuvník + pole mezi min. a max. buy-inem, ukazuje zůstatek) → potvrzení → sedne si.
- Ovládání pro hráče na tahu: Fold, Check / Call, Bet / Raise (posuvník + ½ banku, ¾, bank, all-in), klávesy.
- Svoje karty vidí jen hráč (server je posílá jen jemu), ostatní vidí rubem.
- Pod stolem: Pauza / Vrátit se, Dokoupit, Vstát, odkaz na ověření poslední hry.

## 5. Férovost (provably fair)

Jako blackjack stůl: **hash řetěz** (`seed_chains.game = 'poker'`) + **drand**. **Každá místnost má svůj řetěz**
(`seed_chains.table_id`): hash další hry je seed té předchozí, takže dvě hry na jednom řetězu nesmí běžet naráz –
hash z jedné místnosti by prozradil karty v druhé. Při začátku hry se zveřejní
hash seedu, zvolí se drand kolo, které vyjde až po začátku hry (min. +1 s). Balíček = skutečných 52 karet
zamíchaných Fisher–Yatesem:

```
j = nestranné číslo 0…i z HMAC_SHA256(serverSeed, `${drandRandomness}-${handId}:${k}`) (32bitová čísla, rejection sampling)
```

Rozdávání: po jedné kartě od hráče vlevo od buttonu, dvě kola; burn, flop (3), burn, turn, burn, river.
Na `/ferovost?poker=ID` se ověří hash seedu, drand kolo (a že vyšlo po začátku hry) a že karty hráčů
i board přesně sedí na přepočítaný balíček.

> Důsledek: po hře je seed veřejný, takže jdou dopočítat i karty, které někdo složil. U kámošů to nevadí
> a je to cena za to, že si každou hru jde ověřit.

## 6. Peníze

- **Sednutí / dokoupení** = jeden SQL příkaz: odečte zůstatek v měně místnosti, zapíše žetony do `poker_seats`
  a řádek do ledgeru (`buyin`, `ref = poker:<místnost>`).
- Žetony v `poker_seats.stack` jsou vždy **stav na začátku hry**. Konec hry = jedna transakce: nové stacky všech
  hráčů + uložená hra (`poker_hands`). Součet žetonů se kontroluje (bez rake musí sedět přesně).
- **Pád serveru / výpadek drandu uprostřed hry** → hra se zruší a všichni mají žetony jako před ní
  (v DB nic jiného není). Sedící hráči po restartu zůstanou sedět (ve stavu „pryč“).
- **Vstání** = jeden příkaz: smaže místo, připíše stack na účet, ledger `cashout`.

## 7. Architektura

| Část | Soubor | Co |
|---|---|---|
| shared | `packages/shared/src/poker.ts` | typy, vyhodnocení ruky (nejlepších 5 ze 7), balíček, banky, pravidla sázení (čistý stavový automat hry) |
| shared | `packages/shared/src/money.ts` | formátování Kč |
| DB | `supabase/migrations/20261202000000_poker.sql` | `balance_czk`, `ledger.currency`, `buyin`/`cashout`, `poker_tables`, `poker_seats`, `poker_hands`, chat podle místnosti |
| server | `apps/game/src/poker.ts` | stůl: místa, časovače, hra krok po kroku, soukromé karty, zotavení |
| server | `apps/game/src/poker-db.ts` | SQL: místnosti, buy-in, cashout, uložení hry, ověření |
| server | `apps/game/src/index.ts` | socket události `poker:*`, místnosti `poker:<id>` a `poker-lobby`, Kč u adminu |
| web | `apps/web/src/lib/game/poker.ts` | zustand store + akce |
| web | `apps/web/src/components/poker/*` | lobby, stůl, místa, ovládání, buy-in dialog, chat místnosti |
| web | `/poker`, `/poker/[id]`, `/ferovost?poker=`, admin (Kč), horní lišta, profil, `/dev-preview/poker` | |

**Stav hry na serveru:**

```
waiting ─2+ hráči─► (3 s) blindy ─► shuffling (drand) ─► preflop ─► flop ─► turn ─► river ─► showdown (5 s) ─► waiting
                                                           └── všichni složili / all-in runout ──────────────────┘
```

Po každé změně dostane místnost celý veřejný pohled na stůl (bez cizích karet); každý hráč dostává svoje karty zvlášť.

## 8. Testy

- shared (vitest): pořadí rukou (všechny kategorie, kickery, kolo A-5, shody), balíček (permutace, deterministický),
  banky a side poty, lichý haléř, pravidla sázení (heads-up blindy, min. raise, krátký all-in, vrácení nedorovnané sázky),
  náhodná simulace tisíců her – žetony vždy sedí.
- herní server (vitest): simulace stolu s falešnou DB a drandem – sednutí, hra, timeout → pauza, vstání během hry,
  dokoupení, pád drandu → zrušená hra, peníze sedí.
- UI: `/dev-preview/poker` (bez přihlášení), kontrola v prohlížeči i na mobilu.

## 9. Nasazení (až po odsouhlasení)

1. `psql "$DATABASE_URL" -1 -f supabase/migrations/20261202000000_poker.sql`
2. `pnpm deploy:game`
3. `git push origin main` (web)
