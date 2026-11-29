# MartinBet

Soukromé online kasíno pro kámoše s fiktivní měnou **Martin**. Běží na [martinbet.lol](https://martinbet.lol).

- `apps/web` – Next.js (Vercel): UI, přihlášení přes Discord, vklady, férovost, admin
- `apps/game` – Node.js + Socket.IO (Docker na VPS): herní smyčka rulety, sázky, výplaty
- `packages/shared` – společné typy, logika výsledku (provably fair), formátování Martinů
- `supabase/migrations` – schéma databáze

Plán a rozhodnutí: [docs/PLAN.md](docs/PLAN.md).

## Lokální vývoj

```bash
pnpm install
cp apps/game/.env.example apps/game/.env        # vyplnit
cp apps/web/.env.example apps/web/.env.local    # vyplnit, NEXT_PUBLIC_GAME_URL=http://localhost:4000
pnpm dev:game
pnpm dev:web
pnpm test
```

Pozor: lokální herní server pracuje se stejnou databází jako produkce. Nespouštěj ho zároveň s produkčním.
