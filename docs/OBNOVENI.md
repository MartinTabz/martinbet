# MartinBet: jak aplikaci znovu spustit

Aplikace se 25. 12. 2026 vypnula, protože ji nikdo nepoužíval. Tenhle dokument popisuje, co kde zůstalo a jak
ji vrátit do provozu. Hodnoty hesel a klíčů tu schválně nejsou (repozitář je veřejný), jen místa, kde je najdeš.

Pořadí obnovy: **databáze → kód a migrace → herní server → web → kontrola.**

## 1. Stav po vypnutí

| Část | Stav | Kde |
|---|---|---|
| Web (Vercel projekt `martinbet`) | **smazaný** včetně deploymentů, proměnných a nastavení | postup v části 5 |
| Herní server (kontejner `martinbet-game-1`) | **odstraněný**, neměl žádné volume, takže se neztratila data | postup v části 4 |
| Složka `/docker/martinbet` na VPS `cloud` | zůstala: git klon a `.env.game` | `ssh cloud` |
| Docker image `martinbet-game:latest` na VPS | zůstal (245 MB), postavený z commitu `2565cdf` | `ssh cloud` |
| Databáze a přihlášení (Supabase) | beze změny, viz upozornění níže | projekt `foxkikaxgeunxpcuacpq` |
| Discord aplikace pro přihlášení | beze změny | client ID `1576610423267135588` |
| Doména `martinbet.lol` | zůstala na Vercel účtu, platí do 30. 11. 2027, prodloužení 27 $ | tým `martinsil-projects` |
| DNS záznam `game` → `46.36.37.69` | zůstal | DNS na Vercelu |
| Kód | GitHub `MartinTabz/martinbet` | větev `main` |

Vypnutá aplikace odpovídá takhle: `martinbet.lol` přesměruje na `www.martinbet.lol` a ten vrátí 404 od Vercelu,
`game.martinbet.lol` vrátí 404 od Traefiku.

### Na co si dát pozor

- **Supabase projekt se nejspíš sám pozastaví.** Projekty na bezplatném plánu se bez provozu pozastaví zhruba po
  týdnu (nejdřív přijde e-mail). Z dashboardu jdou obnovit **do 1 roku od pozastavení**, potom už jde jen stáhnout
  zálohu. ([dokumentace](https://supabase.com/docs/guides/platform/free-project-pausing), stav k 12/2026)
- **Zálohu databáze nikdo nedělal.** Jediná kopie dat je v Supabase. Jak ji udělat, je v části 7.
- **Supabase CLI na Macu je přihlášené k jinému účtu**, tenhle projekt v něm není vidět. V dashboardu se přihlas
  účtem, pod kterým projekt vznikl.
- **Doména se může sama prodloužit.** Automatické prodloužení se nekontrolovalo, najdeš ho ve Vercelu v části
  Domains.

## 2. Databáze (Supabase)

1. Otevři [dashboard projektu](https://supabase.com/dashboard/project/foxkikaxgeunxpcuacpq). Pokud je pozastavený,
   klikni na **Resume project** a počkej, až naběhne. Data i nastavení se vrátí.
2. Ověř připojení z Macu (z kořene repozitáře):

   ```bash
   export DATABASE_URL="$(grep '^DATABASE_URL=' apps/game/.env | cut -d= -f2- | tr -d '"')"
   psql "$DATABASE_URL" -c "select count(*) from public.profiles"
   ```

   `psql` je v `/opt/homebrew/opt/libpq/bin`, pokud ho shell nenajde.
3. V **Authentication → Providers** nech zapnutý jen **Discord**. E-mail byl při vypnutí taky zapnutý. **Vypni ho**,
   aplikace ho nepoužívá a jde přes něj obejít seznam povolených hráčů (viz část 3).
4. V **Authentication → URL Configuration** má být:
   - Site URL `https://martinbet.lol`
   - Redirect URLs `https://martinbet.lol/auth/callback` a pro vývoj `http://localhost:3000/auth/callback`
5. V [Discord Developer Portal](https://discord.com/developers/applications/1576610423267135588) musí být v OAuth2
   redirect `https://foxkikaxgeunxpcuacpq.supabase.co/auth/v1/callback`.

Stav při vypnutí: Postgres 17, region `eu-west-1`, 24 MB dat, 4 účty (všechny přes Discord), žádná rozehraná hra
ani hráč u pokerového stolu. V databázi běží dvě úlohy `pg_cron`: `martinbet-chat-cleanup` (maže zprávy starší 12
hodin) a `martinbet-crash-cleanup` (maže stará kola crashe bez sázek).

### Když už Supabase projekt neexistuje

1. Založ nový projekt (region `eu-west-1`) a spusť všechny migrace podle názvu, od nejstarší:

   ```bash
   for f in supabase/migrations/*.sql; do psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f "$f" || break; done
   ```

2. Pokud máš zálohu, obnov data podle
   [návodu Supabase](https://supabase.com/docs/guides/platform/migrating-within-supabase/dashboard-restore).
   Bez zálohy začínají všichni od nuly. Správce a povolené hráče nastaví migrace `20261129010000_allowlist_chat.sql`.
3. Zapni Discord provider (client ID a secret z Discord Developer Portalu) a v Discordu přidej novou adresu
   `https://<nový-projekt>.supabase.co/auth/v1/callback`.
4. Všude vyměň `DATABASE_URL`, `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` a `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

`DATABASE_URL` je **Session pooler** (port 5432) z Connect → Connection string.

## 3. Kód a migrace

V produkci běžel commit `2565cdf`. Až po vypnutí přibyl do `main` commit `3b508ad`, který opravuje chyby, které
hráči viděli, a dvě bezpečnostní díry. **V provozu ještě nikdy neběžel** a potřebuje dvě migrace, které
v produkční databázi nejsou. Spusť je **před** herním serverem:

```bash
git switch main && git pull

# 1) dvě chybějící migrace
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f supabase/migrations/20261225000000_discord_signup_only.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f supabase/migrations/20261225010000_poker_chain_per_table.sql

# 2) kontrola, že se mezitím nikdo cizí nedostal dovnitř
psql "$DATABASE_URL" -c "select p.username, p.role, p.status, u.raw_app_meta_data->>'provider' as provider, p.created_at
  from public.profiles p join auth.users u on u.id = p.id order by p.created_at"

# 3) testy
pnpm install && pnpm test
```

V kontrole mají být 4 účty založené před vypnutím, všechny s `discord`, a jediný `admin` jsi ty.

## 4. Herní server (VPS `cloud`)

Kontejner běží za Traefikem ze složky `n8n`, který musí běžet a mít síť `n8n_default`. Certifikát pro
`game.martinbet.lol` si Traefik vyřídí sám.

```bash
pnpm deploy:game
```

Skript se přihlásí na VPS jako `agent`, v `/docker/martinbet` stáhne `main`, postaví image a spustí kontejner.
Totéž ručně:

```bash
ssh cloud
cd /docker/martinbet
git pull --ff-only
docker compose -f deploy/docker-compose.yml up -d --build game
docker compose -f deploy/docker-compose.yml ps
```

**Tajné údaje** jsou v `/docker/martinbet/.env.game` (práva 600): `DATABASE_URL` a `SUPABASE_URL`. Stejné hodnoty
jsou na Macu v `apps/game/.env`. `PORT` a `ALLOWED_ORIGINS` nastavuje `deploy/docker-compose.yml`.

**Na jiném serveru:** naklonuj repozitář do `/docker/martinbet`, vytvoř `.env.game`, uprav v `docker-compose.yml`
síť a `certresolver` podle tamního Traefiku a změň DNS záznam `game`:

```bash
vercel dns ls martinbet.lol
vercel dns rm <id-záznamu>
vercel dns add martinbet.lol game A <nová-IP>
```

Herní server smí běžet jen jeden. Lokální `pnpm dev:game` používá stejnou databázi, nespouštěj ho zároveň.

## 5. Web (Vercel)

Z kořene repozitáře, přihlášený jako `martinsil` (`vercel whoami`):

```bash
# projekt
vercel project create martinbet
vercel project update martinbet --framework nextjs --root-directory apps/web --node-version 26.x \
  --source-files-outside-root-directory

# propojení složky; stará složka .vercel ukazuje na smazaný projekt
rm -rf .vercel
vercel link --yes --project martinbet

# proměnné: první dvě hodnoty jsou v apps/web/.env.local a v Supabase (Settings → API Keys)
vercel env add NEXT_PUBLIC_SUPABASE_URL -e production,preview,development --no-sensitive
vercel env add NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY -e production,preview,development --no-sensitive
vercel env add NEXT_PUBLIC_GAME_URL -e production,preview,development --no-sensitive --value https://game.martinbet.lol

# domény
vercel domains add martinbet.lol martinbet
vercel domains add www.martinbet.lol martinbet --redirect martinbet.lol --redirect-status-code 308

# automatické nasazení z GitHubu a první nasazení
vercel git connect https://github.com/MartinTabz/martinbet.git
vercel project update martinbet --git-branch main
vercel deploy --prod
```

Pozor na `NEXT_PUBLIC_GAME_URL`: v `apps/web/.env.local` je `http://localhost:4000`, na Vercelu musí být
`https://game.martinbet.lol`. Proměnné `NEXT_PUBLIC_*` se vkládají při buildu, po každé změně nasaď znovu.

Ostatní nastavení bylo výchozí: build a install příkazy automaticky, region funkcí `iad1`, Fluid Compute zapnuté,
ochrana deploymentů Vercel Authentication pro vše kromě vlastních domén, žádné integrace ani cron úlohy. Od
připojení GitHubu každý push do `main` nasadí web a push do jiné větve vytvoří náhled.

## 6. Kontrola po spuštění

```bash
curl https://game.martinbet.lol/health          # {"ok":true,"online":0}
curl -sI https://martinbet.lol/login | head -1        # 200
curl -sI https://www.martinbet.lol/login | head -1    # 308 na martinbet.lol
ssh cloud 'docker logs --tail 50 martinbet-game-1'
```

Pak v prohlížeči:

1. přihlášení přes Discord projde a zůstatek sedí,
2. ruleta odpočítává a točí se (server je připojený k databázi i k losování drand),
3. malá sázka se odečte a vyplatí, v historii je zapsaná,
4. chat funguje a stránka Admin ukazuje hráče.

| Problém | Příčina |
|---|---|
| Web běží, ale hry se nepřipojí | špatná `NEXT_PUBLIC_GAME_URL`, nebo doména chybí v `ALLOWED_ORIGINS` |
| `game.martinbet.lol` vrací 404 | kontejner neběží nebo není v síti `n8n_default` |
| Kontejner se pořád restartuje | chybí `.env.game`, nebo je databáze pozastavená |
| Poker nezačne rozdání | nespustila se migrace `20261225010000_poker_chain_per_table.sql` |
| Přihlášení skončí na `/login?chyba=1` | Redirect URLs v Supabase nebo redirect v Discordu |

## 7. Záloha databáze

```bash
mkdir -p ~/Zalohy && chmod 700 ~/Zalohy
pg_dump "$DATABASE_URL" -Fc -n public -n auth -f ~/Zalohy/martinbet-$(date +%Y%m%d).dump
```

Obsahuje e-maily a Discord ID hráčů. **Nikdy ji nedávej do repozitáře.**

## 8. Co případně zbývá uklidit

Pokud už se aplikace vracet nebude, dá se navíc smazat: Supabase projekt, Discord aplikace, automatické prodloužení
domény a DNS záznam `game`, na VPS složka `/docker/martinbet` a image `martinbet-game:latest`. Smazáním Supabase
projektu zmizí všechny účty, zůstatky a historie.
