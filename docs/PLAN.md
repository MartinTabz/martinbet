# MartinBet – plán projektu

Hobby online kasíno s fiktivní měnou **Martin**, hostované na `martinbet.lol`.
První hra: **Ruleta** (červená 2×, černá 2×, zelená 14×). Později: **Mines**.

> Stav: návrh, zatím se nic neprogramuje. Otevřené otázky jsou na konci (sekce 11).

---

## 1. Hlavní rozhodnutí: proč ne „jen Next.js na Vercelu“

Ruleta je **živá hra sdílená všemi hráči**: jeden společný časovač, jedno kolo, všichni vidí
sázky ostatních a točení ve stejný okamžik. K tomu je potřeba:

- **jeden dlouho běžící proces**, který drží stav kola a časovač (15 s odpočet → točení → výsledek),
- **trvalé WebSocket spojení** s každým hráčem, přes které se posílají události v reálném čase.

Vercel Functions jsou bezestavové a krátkodobé: nemůžou držet časovač ani WebSocket server.
Šlo by to obejít (Supabase Realtime + plánovač), ale časování by bylo nespolehlivé a logika
rozházená. Proto je to rozdělené na dvě části:

| Část | Co dělá | Kde běží | Doména |
|---|---|---|---|
| **web** (Next.js) | UI, přihlášení, profil, historie, admin, ověření férovosti | Vercel Pro | `martinbet.lol` |
| **game** (Node.js) | herní smyčka rulety, sázky, výplaty, WebSockety | Docker na Hostingeru | `game.martinbet.lol` |
| **databáze + auth** | uživatelé, zůstatky, účetní kniha, kola, sázky | Supabase (EU) | – |

Next.js tedy zůstává (znáš ho a pro UI je ideální), jen herní server je samostatná služba.
Takhle to v principu dělají i velké weby typu CSGOEmpire.

**Upstash Redis zatím není potřeba.** Herní server bude jedna instance a stav kola drží v paměti
(a průběžně v Postgresu). Redis dává smysl až při víc instancích serveru nebo pro rate-limiting
na Vercelu – můžeme ho přidat později bez přestavby.

**Supabase vs. vlastní Postgres:** doporučuju Supabase – dostaneme k tomu hotové Auth
(uzavřené přihlášení), dashboard a zálohy. Herní server se připojí přímo na Supabase Postgres.

---

## 2. Technologie

**Monorepo** (pnpm workspaces), TypeScript všude:

```
martinbet/
├─ apps/
│  ├─ web/        Next.js 16 (App Router), Tailwind, shadcn/ui, Motion – Vercel
│  └─ game/       Node.js 24 + Socket.IO – Docker image → Hostinger
├─ packages/
│  ├─ shared/     typy socket událostí (zod), logika rulety, provably-fair, formátování Martinů
│  └─ db/         Drizzle ORM schéma + migrace (sdílené webem i game serverem)
└─ docs/
```

- **Socket.IO** – automatický reconnect, potvrzení zpráv (acks), místnosti. Klient i server
  sdílí typy událostí z `packages/shared`, takže se nic „nerozjede“.
- **Drizzle ORM** – typované SQL, migrace v repu.
- **Sdílená logika výsledku** – stejný kód počítá výsledek na serveru i na stránce
  „Ověřit kolo“ v prohlížeči.
- **Deploy**: web přes Vercel Git integraci; game přes GitHub Actions → Docker image do GHCR →
  na serveru `docker compose pull && up -d` (nebo Watchtower). TLS přes Caddy/Traefik na serveru.
- **DNS**: `martinbet.lol` je na Vercel DNS (ověřeno, tým `martinsil-projects`), takže
  `A game.martinbet.lol → IP Hostingeru` nastavím přes `vercel dns add`.

---

## 3. Náhoda: provably fair, ne `Math.random()`

`Math.random()` není kryptograficky bezpečný a hlavně nikdo nemůže ověřit, že výsledek nebyl
zmanipulovaný. Použijeme stejný princip jako CSGO weby – **„provably fair“** – kde výsledek
nemůže ovlivnit ani hráč, ani provozovatel (ty), a každý si ho může zpětně ověřit.

### 3.1 Tři ingredience

1. **Server seed z kryptografického generátoru** – `crypto.randomBytes(32)` (CSPRNG operačního
   systému, zdroj entropie z hardwaru/jádra).
2. **Hash řetěz (commit předem)** – při startu vygenerujeme řetěz např. 10 milionů seedů:
   `seed[n-1] = SHA256(seed[n])`. Používají se **odzadu**. Poslední hash řetězu se zveřejní
   na stránce Férovost ještě před prvním kolem. Tím je „předem zamčené“ pořadí všech seedů –
   server si nemůže vybrat seed, který se mu hodí.
3. **Veřejný seed, který v době sázení ještě neexistuje** – náhodnost z
   **drand** (League of Entropy – veřejný randomness beacon provozovaný Cloudflare, Protocol Labs,
   univerzitami…, nové číslo každé 3 s). Při startu kola server oznámí *„výsledek použije drand
   round č. R“*, kde R je kolo beaconu až **po skončení sázek**. Server ho tedy nemůže znát dopředu.

### 3.2 Výpočet výsledku

```
hash   = HMAC_SHA256(key = serverSeed, msg = drandRandomness + ":" + roundId)
číslo  = první 52 bitů hashe → nestranně (rejection sampling) na 0–14
barva  = 0 → zelená, 1–7 → červená, 8–14 → černá
```

15 políček: 1× zelená, 7× červená, 7× černá. Pravděpodobnosti a výplaty:

| Barva | Šance | Výplata | Očekávaná hodnota |
|---|---|---|---|
| Červená | 7/15 = 46,7 % | 2× | 0,933 |
| Černá | 7/15 = 46,7 % | 2× | 0,933 |
| Zelená | 1/15 = 6,7 % | 14× | 0,933 |

(„Výhoda kasína“ 6,67 % – stejně jako u CSGO rulet. Lze změnit, je to jen konfigurace.)

### 3.3 Ověření hráčem

Po kole server zveřejní `serverSeed`. Kdokoliv na stránce **„Ověřit kolo“** zkontroluje:
1. `SHA256(serverSeed)` = hash zveřejněný před kolem (a navazuje na řetěz),
2. drand round R má opravdu danou náhodnost (ověřitelné na api.drand.sh),
3. výpočet dá stejné číslo.

Pokud drand nebude dostupný, kolo se o pár sekund pozdrží a zkusí znovu (záložní relay);
výsledek se nikdy nepočítá bez něj.

### 3.4 Stejná animace u všech

Z hashe se odvodí i přesné místo dopadu uvnitř políčka, takže všichni vidí pás zastavit na
stejném pixelu. Klienti si synchronizují čas se serverem, takže kdo se připojí během točení,
naskočí do animace na správném místě.

---

## 4. Ruleta – průběh kola

Stavový automat na game serveru:

```
           první sázka
  IDLE ───────────────────► BETTING (15 s odpočet, sázky povoleny)
   ▲                              │ čas vypršel → sázky zamčeny
   │                              ▼
   │                         ROLLING (~7 s animace, výsledek už je spočítaný)
   │                              │
   │                              ▼
   └──────────────────────── RESULT (~3 s, výplaty, odhalení seedu)
```

- **IDLE**: nikdo nesází, kolo „spí“. Ukazuje se historie posledních výsledků.
- **BETTING**: první sázka spustí 15 s odpočet. Všichni vidí sázky ostatních živě
  (tři sloupce: červená / zelená / černá, se jmény a částkami).
- **ROLLING**: drand round dorazí → výsledek → všem se pošle `{číslo, začátek točení, dopad}`.
- **RESULT**: výhry se připíšou v jedné DB transakci, seed se odhalí, kolo se uloží do historie.
  Pak zpět do IDLE (viz otázka 11.4).

Hráč může v jednom kole vsadit na víc barev a víckrát. Limity (min/max sázka, max na kolo)
jsou konfigurace.

### Socket události (návrh)

| Směr | Událost | Obsah |
|---|---|---|
| S→K | `roulette:state` | celý stav při připojení (fáze, odpočet, sázky, historie, hash) |
| S→K | `roulette:round_started` | id kola, `serverSeedHash`, drand round, konec sázek |
| S→K | `roulette:bet_placed` | uživatel, barva, částka |
| S→K | `roulette:rolling` | výsledek, čas startu animace, offset dopadu |
| S→K | `roulette:result` | výsledek, odhalený seed, výhry |
| S→K | `wallet:balance` | nový zůstatek (jen danému hráči) |
| S→K | `presence:count` | počet online hráčů |
| K→S | `roulette:bet` | `{color, amount}` → ack `{ok, balance}` nebo chyba |

---

## 5. Měna „Martin“

- Ukládá se jako **celé číslo (bigint)** – žádné floaty, žádné zaokrouhlovací chyby.
  (Pokud budeš chtít desetinná místa, uložíme v setinách – viz otázka 11.2.)
- Skloňování přes `Intl.PluralRules('cs')`:
  `1 Martin`, `2–4 Martinové`, `0 / 5+ Martinů`, `1,5 Martinu`.
- Vlastní ikonka mince, formát `12 500 Martinů`.
- Nový hráč dostane startovní zůstatek (např. 1 000 Martinů). Admin může přidat/odebrat.
  Volitelně denní bonus, ať se dá hrát i po prohře.

### Integrita peněz

- Zůstatek se mění **jen na serveru**, nikdy podle klienta. Klient posílá pouze „chci vsadit X na barvu Y“.
- Každá změna = řádek v **účetní knize** (`ledger`) + atomická úprava zůstatku v transakci:
  `UPDATE wallets SET balance = balance - X WHERE user_id = ? AND balance >= X` – nejde jít do mínusu,
  nejde vsadit dvakrát stejné peníze ani při spamování.
- DB constraint `balance >= 0`. Zůstatek jde vždy zpětně zrekonstruovat z knihy.
- Při pádu serveru uprostřed kola: při startu se nedokončená kola dohrají (výsledek je
  deterministický ze seedu + drand) nebo vrátí sázky.

---

## 6. Přihlášení (uzavřené)

Supabase Auth s **vypnutou veřejnou registrací**. Kamarád ti napíše → ty ho v adminu přidáš.

Dvě varianty (viz otázka 11.1):

- **A) Discord login + allowlist** *(doporučuji, kámoši z CSGO ho mají všichni)* – kdokoliv může
  kliknout „Přihlásit přes Discord“, ale dovnitř pustí jen Discord účty, které máš v allowlistu.
  Ostatní uvidí „Nemáš přístup – napiš Martinovi“ a ty v adminu jedním klikem schválíš.
- **B) Jméno + heslo** – v adminu vytvoříš účet a pošleš kamarádovi dočasné heslo.

Herní server ověřuje přihlášení tak, že klient při připojení socketu pošle Supabase access token
(JWT) a server ho ověří přes JWKS Supabase projektu.

---

## 7. Databáze (Supabase Postgres)

| Tabulka | Účel |
|---|---|
| `profiles` | id (= auth.users), username, avatar, role (`admin`/`player`), stav (`pending`/`active`/`banned`) |
| `wallets` | user_id, balance (bigint, ≥ 0) |
| `ledger` | user_id, delta, důvod (`bet`, `payout`, `admin_grant`, `bonus`, `refund`), odkaz na kolo/sázku, balance_after |
| `seed_chains` | id, terminal hash (veřejný), počet seedů, aktuální index |
| `roulette_rounds` | id, stav, server_seed_hash, server_seed (až po kole), drand_round, drand_randomness, číslo, barva, časy |
| `roulette_bets` | round_id, user_id, barva, částka, výplata |

**RLS**: z prohlížeče jen čtení (vlastní ledger, veřejná historie kol). Všechny zápisy dělá
jen game server / admin server actions se service klíčem.

---

## 8. Stránky webu

- `/` – ruleta: horizontální pás políček (CSGO styl), odpočet, panel sázky
  (částka, rychlá tlačítka +10 / +100 / ½ / 2× / max), tři sloupce sázek, posledních 100 výsledků,
  počet hráčů online.
- `/login` – přihlášení / „čekáš na schválení“.
- `/profil` – zůstatek, historie sázek a pohybů, statistiky.
- `/ferovost` – vysvětlení provably fair, veřejný hash řetězu, ověření libovolného kola.
- `/admin` – uživatelé (schválit, ban, přidat Martiny), přehled kol, nastavení limitů.
- Zvuky (odpočet, točení, výhra) s možností vypnout. Mobil-first, tmavý vzhled.

---

## 9. Postup (milníky)

1. **Základ** – monorepo, Supabase projekt + migrace, Vercel projekt + doména, Docker + Caddy na
   Hostingeru, `game.martinbet.lol`, CI/CD. Výsledek: prázdná stránka a „hello“ přes socket na produkci.
2. **Účty a peníze** – přihlášení, allowlist, admin, peněženka + ledger.
3. **Herní server rulety** – stavový automat, hash řetěz, drand, sázky, výplaty, zotavení po pádu, testy
   (unit testy výsledků + simulace milionu kol pro kontrolu rozložení).
4. **UI rulety** – animace pásu, panel sázek, živé sázky, historie, synchronizace času.
5. **Férovost** – veřejná stránka s ověřením kola.
6. **Doladění** – zvuky, mobil, profil, žebříček, případně chat.
7. **Později: Mines** – stejný provably-fair princip (server seed + client seed + nonce), ale je to hra
   jednoho hráče bez společného časovače, takže poběží jako další modul game serveru.

---

## 10. Rozhodnutí (29. 11. 2026)

- **Přihlášení**: Discord přes Supabase Auth. Nový účet je `pending`, dokud ho admin neschválí.
  Úplně první přihlášený uživatel se automaticky stane adminem (Martin).
- **Částky**: v DB celé číslo v setinách (`34756`), v UI se dvěma desetinnými místy (`347,56`).
- **Vklady**: fiktivní platební brána bez zadávání jakýchkoliv údajů o kartě,
  max. 10 000 Martinů za klouzavou hodinu. Startovní zůstatek 0.
- **Sázky**: min. 1 Martin, max. 100 000 Martinů za sázku.
- **Kola**: pokud se v kole sázelo, další odpočet běží hned. Když v automaticky spuštěném kole nikdo
  nevsadí, ruleta se vrátí do klidu (seed se nezahodí) a čeká na první sázku.
- **Vzhled**: inspirace RainBet, šedá místo modré, primární barva zlatá. Logo: vlastní psací
  wordmark (font Courgette, OFL) se zlatou korunkou místo tečky nad „i“.
- **Bez GitHub Actions**: herní server se buildí přímo na VPS (`pnpm deploy:game`), web nasazuje Vercel z Gitu.
- **Bez Drizzle**: herní server používá čisté SQL přes `postgres` (postgres.js), schéma je v `supabase/migrations`.
- **Chat**: později.

## 11. Provoz

| Co | Kde |
|---|---|
| Web | Vercel projekt `martinbet` (root `apps/web`) → `martinbet.lol` |
| Herní server | VPS `/docker/martinbet`, `docker compose -f deploy/docker-compose.yml`, Traefik → `game.martinbet.lol` |
| Secrets serveru | `/docker/martinbet/.env.game` (`DATABASE_URL`, `SUPABASE_URL`) |
| Nasazení serveru | `pnpm deploy:game` (git pull + rebuild na VPS) |
| Migrace | `psql "$DATABASE_URL" -f supabase/migrations/<soubor>.sql` |
