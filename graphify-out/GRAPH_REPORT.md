# Graph Report - martinbet  (2026-12-01)

## Corpus Check
- 138 files · ~73,837 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: (none) 4, .example 2)

## Summary
- 1038 nodes · 3036 edges · 39 communities (35 shown, 4 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 70 edges (avg confidence: 0.87)
- Token cost: 171,629 input · 0 output

## Community Hubs (Navigation)
- Web UI Components & Admin
- Blackjack Table Server
- Single-Player Blackjack
- Next.js App Shell & Auth
- Blackjack Table UI & Sounds
- Plinko Game
- Crash Game Server & Seed Chains
- Crash Game UI
- Web Dependencies
- Game Server Dependencies
- Mines Game Server
- Shared/Game TS Config
- Wallet & Admin SQL
- Roulette Round Lifecycle
- Docker Compose Deploy
- Web TS Config
- Socket Server Entry
- drand & Game Constants
- Shared Package Manifest
- Provably Fair Design Docs
- Money Formatting
- Deploy & Decisions Docs
- Auth & Infra Plan Docs
- Monorepo Scripts
- JWT Auth & DB Access
- Project Overview Docs
- Fairness Hash Math
- Roulette Dev Preview
- Shared Event Types
- Blackjack Table Arch Docs
- Chat
- Roulette Betting
- Roulette Strip Easing
- Blackjack Table Rules
- pnpm Workspace
- Refund & Recovery Model
- Game Deploy Script

## God Nodes (most connected - your core abstractions)
1. `play()` - 66 edges
2. `useGame` - 62 edges
3. `sql` - 45 edges
4. `next` - 42 edges
5. `UserError` - 39 edges
6. `martins()` - 38 edges
7. `react` - 37 edges
8. `clsx` - 35 edges
9. `lucide-react` - 32 edges
10. `BjTable()` - 30 edges

## Surprising Connections (you probably didn't know these)
- `apps/web – Next.js UI on Vercel` --semantically_similar_to--> `web (Next.js on Vercel, martinbet.lol)`  [INFERRED] [semantically similar]
  README.md → docs/PLAN.md
- `apps/game – Node.js + Socket.IO game server` --semantically_similar_to--> `game server (Node.js, Docker on Hostinger VPS, game.martinbet.lol)`  [INFERRED] [semantically similar]
  README.md → docs/PLAN.md
- `BjVerify()` --indirect_call--> `cardFromIndex()`  [INFERRED]
  apps/web/src/app/(app)/ferovost/BjVerify.tsx → packages/shared/src/blackjack.ts
- `BjtVerify()` --indirect_call--> `cardFromIndex()`  [INFERRED]
  apps/web/src/app/(app)/ferovost/BjtVerify.tsx → packages/shared/src/blackjack.ts
- `verify()` --calls--> `bjtCardSequence()`  [EXTRACTED]
  apps/game/src/bjtable-db.ts → packages/shared/src/bjtable.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Provably fair pipeline: CSPRNG server seed + hash chain + drand → HMAC outcome → verification** — docs_plan_server_seed_csprng, docs_plan_hash_chain, docs_plan_drand, docs_plan_roulette_outcome_formula, docs_plan_round_verification [EXTRACTED 1.00]
- **Blackjack table architecture across shared, DB, server and web layers** — docs_blackjack_stul_shared_bjtable, docs_blackjack_stul_migration, docs_blackjack_stul_game_bjtable, docs_blackjack_stul_bjt_socket_room, docs_blackjack_stul_web_store [EXTRACTED 1.00]
- **Blackjack table fairness flow: own seed chain + drand → card derivation → browser verification** — docs_blackjack_stul_blackjack_seed_chain, docs_plan_drand, docs_blackjack_stul_card_derivation, docs_blackjack_stul_fairness_verify [EXTRACTED 1.00]
- **Gold crown brand identity assets** — apps_web_public_crown_crown_badge, apps_web_public_logo_martinbet_logo, apps_web_src_app_icon_app_favicon, apps_web_public_logo_gold_crown_brand_mark [EXTRACTED 1.00]

## Communities (39 total, 4 thin omitted)

### Community 0 - "Web UI Components & Admin"
Cohesion: 0.05
Nodes (87): Admin(), STATUS, UserRow(), submitGrant(), Allowlist(), AdminPage(), metadata, BjtVerify() (+79 more)

### Community 1 - "Blackjack Table Server"
Cohesion: 0.05
Nodes (43): ACTIONS, BjTable, BjtEvents, BjtSettleBet, BjtStore, Play, Round, Seat (+35 more)

### Community 2 - "Single-Player Blackjack"
Cohesion: 0.06
Nodes (76): json(), verify(), action(), advance(), afterPeek(), debit(), draw(), endOnBlackjack() (+68 more)

### Community 3 - "Next.js App Shell & Auth"
Cohesion: 0.05
Nodes (51): nextConfig, @supabase/ssr@^0.12.7, Crown Badge Icon (crown.svg), Gold Crown Brand Mark, MartinBet Wordmark Logo (logo.svg), AppLayout(), metadata, ProfilePage() (+43 more)

### Community 4 - "Blackjack Table UI & Sounds"
Cohesion: 0.07
Nodes (58): zustand@^5.1.0, BlackjackTablePage(), metadata, Page(), base(), c(), frozen(), hand() (+50 more)

### Community 5 - "Plinko Game"
Cohesion: 0.07
Nodes (53): drop(), nextSeed(), nextSeeds, queues, settle(), sha(), state(), verify() (+45 more)

### Community 6 - "Crash Game Server & Seed Chains"
Cohesion: 0.07
Nodes (30): ChainGame, ChainSeed, createChain(), seedAt(), seedFor(), sha(), takeNextSeed(), Bet (+22 more)

### Community 7 - "Crash Game UI"
Cohesion: 0.09
Nodes (45): CrashPage(), metadata, Page(), NAMES, Preview(), sleep(), user(), AUTO_PRESETS (+37 more)

### Community 8 - "Web Dependencies"
Cohesion: 0.07
Nodes (34): dependencies, clsx@^2.1.1, lucide-react@^1.84.0, @martinbet/shared@workspace:*, next@16.4.6, react@19.3.1, react-dom@19.3.1, socket.io-client@^4.8.4 (+26 more)

### Community 9 - "Game Server Dependencies"
Cohesion: 0.08
Nodes (32): dependencies, jose@^6.2.18, @martinbet/shared@workspace:*, postgres@^4.1.1, socket.io@^4.8.4, zod@^4.6.7, devDependencies, esbuild@^0.27.0 (+24 more)

### Community 10 - "Mines Game Server"
Cohesion: 0.15
Nodes (25): cashout(), Game, games, nextSeed(), nextSeeds, persist(), pgArray(), restore() (+17 more)

### Community 11 - "Shared/Game TS Config"
Cohesion: 0.08
Nodes (23): compilerOptions, lib, types, extends, include, compilerOptions, lib, types (+15 more)

### Community 12 - "Wallet & Admin SQL"
Cohesion: 0.14
Nodes (21): sql, adminUpdate(), adminUsers(), allowlist(), allowlistAdd(), allowlistRemove(), chains(), deposit() (+13 more)

### Community 13 - "Roulette Round Lifecycle"
Cohesion: 0.20
Nodes (4): Roulette, RouletteEvents, sleep(), RoundView

### Community 14 - "Docker Compose Deploy"
Cohesion: 0.10
Nodes (20): context, dockerfile, ALLOWED_ORIGINS, PORT, build, env_file, environment, image (+12 more)

### Community 15 - "Web TS Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 16 - "Socket Server Entry"
Cohesion: 0.14
Nodes (13): bjtStore, bjt, crash, errorText(), handle(), httpServer, IO, io (+5 more)

### Community 17 - "drand & Game Constants"
Cohesion: 0.18
Nodes (13): fetchDrand(), sleep(), Round, DEPOSIT_LIMIT_PER_HOUR, DEPOSIT_PRESETS, DRAND, drandRoundTime(), MAX_BET (+5 more)

### Community 18 - "Shared Package Manifest"
Cohesion: 0.15
Nodes (15): devDependencies, @types/node@^24, typescript@5.9.3, vitest@^5.1.2, exports, @types/node, typescript, vitest (+7 more)

### Community 19 - "Provably Fair Design Docs"
Cohesion: 0.18
Nodes (14): Blackjack seed chain (seed_chains.game = 'blackjack') + drand, Card derivation: floor(f(n)×52) from HMAC_SHA256(serverSeed, drand-roundId:i), Blackjack table fairness check (/ferovost?bjstul=ID), DB tables (profiles, wallets, ledger, seed_chains, roulette_rounds, roulette_bets), drand public randomness beacon (League of Entropy), SHA256 hash chain commit (seeds used backwards, terminal hash published), Roulette payouts & 6.67% house edge (red/black 2×, green 14×), Milestones (foundation → accounts → roulette server/UI → fairness → polish → Mines) (+6 more)

### Community 20 - "Money Formatting"
Cohesion: 0.15
Nodes (12): setCents(), setCents(), setCents(), setCents(), setCents(), fieldText(), CENTS, fmt2 (+4 more)

### Community 21 - "Deploy & Decisions Docs"
Cohesion: 0.18
Nodes (11): Blackjack table deploy steps (psql migration, deploy:game, push web), Migration 20261201010000_blackjack_table.sql (blackjack_rounds, blackjack_bets), Bet limits 1 – 100 000 Martinů, Decisions of 29. 11. 2026, pnpm deploy:game (build on VPS, no GitHub Actions), Drizzle ORM (planned, later dropped), Fake payment gateway deposits (max 10 000 Martinů per rolling hour), First logged-in user becomes admin (+3 more)

### Community 22 - "Auth & Infra Plan Docs"
Cohesion: 0.22
Nodes (9): Closed login: Discord via Supabase Auth + admin approval (pending), game server (Node.js, Docker on Hostinger VPS, game.martinbet.lol), Roulette (first game), Roulette socket events (roulette:*, wallet:balance, presence:count), Roulette state machine (IDLE→BETTING 15 s→ROLLING→RESULT), Socket.IO with shared typed events, Game server auth via Supabase JWT verified with JWKS, Supabase (Postgres + Auth, EU) (+1 more)

### Community 23 - "Monorepo Scripts"
Cohesion: 0.18
Nodes (10): name, packageManager, private, scripts, build, deploy:game, dev:game, dev:web (+2 more)

### Community 24 - "JWT Auth & DB Access"
Cohesion: 0.27
Nodes (6): jwks, loadMe(), verifyToken(), Sql, Tx, env

### Community 25 - "Project Overview Docs"
Cohesion: 0.24
Nodes (8): Martin currency (bigint cents, Czech pluralization), MartinBet project plan, pnpm monorepo (apps/web, apps/game, packages/shared), web (Next.js on Vercel, martinbet.lol), Web pages (/, /login, /profil, /ferovost, /admin), apps/web – Next.js UI on Vercel, MartinBet (README), packages/shared – shared types, provably fair logic, Martin formatting

### Community 26 - "Fairness Hash Math"
Cohesion: 0.42
Nodes (8): colorOf(), computeRoll(), enc, hmacSha256Hex(), numberFromHash(), offsetFromHash(), rollMessage(), toHex()

### Community 27 - "Roulette Dev Preview"
Cohesion: 0.36
Nodes (7): Page(), mockBets(), NAMES, Preview(), setPhase(), user(), TIMING

### Community 28 - "Shared Event Types"
Cohesion: 0.32
Nodes (7): SocketData, GameStore, ChatMessage, FairRound, FinishedRound, HistoryItem, Me

### Community 29 - "Blackjack Table Arch Docs"
Cohesion: 0.29
Nodes (8): Socket events bjt:* and room bjt (apps/game/src/index.ts), /dev-preview/blackjack-stul (no-login UI preview), apps/game/src/bjtable.ts (seats, round FSM, timers, money, recovery), Insurance (dealer ace, 10 s, half bet, pays 2:1), Blackjack round state machine (idle→betting→locked→dealing→insurance→playing→dealer→settled), packages/shared/src/bjtable.ts (table view types, actions, hand evaluation), Blackjack table tests (vitest shared + full table simulation with fake DB/drand), apps/web/src/lib/game/bjtable.ts zustand store + components/bjtable

### Community 30 - "Chat"
Cohesion: 0.33
Nodes (6): lastSent, recentChat(), Row, sendChat(), toMessage(), CHAT_MAX_LENGTH

### Community 31 - "Roulette Betting"
Cohesion: 0.43
Nodes (4): BetError, Color, BetView, RollResult

### Community 32 - "Roulette Strip Easing"
Cohesion: 0.73
Nodes (6): bezier(), a(), b(), c(), calc(), slope()

### Community 33 - "Blackjack Table Rules"
Cohesion: 0.33
Nodes (6): 10 s per decision, auto Stand on timeout, Round opened by first bet + 10 s betting window, Blackjack rules (infinite deck, 3:2, dealer stands on 17, one split), Blackjack stůl (multiplayer blackjack table), Seat leaving, 20 s disconnect release, kick after 3 rounds without bet, Table rules: 1 table, 3 seats, max 2 seats per player, everything public

### Community 34 - "pnpm Workspace"
Cohesion: 0.40
Nodes (4): allowBuilds, esbuild, minimumReleaseAgeExclude, packages

## Knowledge Gaps
- **14 isolated node(s):** `Blackjack stůl (multiplayer blackjack table)`, `Round opened by first bet + 10 s betting window`, `10 s per decision, auto Stand on timeout`, `Blackjack rules (infinite deck, 3:2, dealer stands on 17, one split)`, `Seat leaving, 20 s disconnect release, kick after 3 rounds without bet` (+9 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 235 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `Next.js App Shell & Auth` to `Web UI Components & Admin`, `Single-Player Blackjack`, `Blackjack Table UI & Sounds`, `Plinko Game`, `Crash Game UI`, `Web Dependencies`, `Roulette Dev Preview`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **What connects `Blackjack stůl (multiplayer blackjack table)`, `Round opened by first bet + 10 s betting window`, `10 s per decision, auto Stand on timeout` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Web UI Components & Admin` be split into smaller, more focused modules?**
  _Cohesion score 0.05365126676602087 - nodes in this community are weakly interconnected._
- **Why does `play()` connect `Blackjack Table UI & Sounds` to `Web UI Components & Admin`, `Single-Player Blackjack`, `Next.js App Shell & Auth`, `Plinko Game`, `Crash Game UI`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Should `Blackjack Table Server` be split into smaller, more focused modules?**
  _Cohesion score 0.05326460481099656 - nodes in this community are weakly interconnected._
- **Why does `Card` connect `Blackjack Table Server` to `Web UI Components & Admin`, `Single-Player Blackjack`, `Blackjack Table UI & Sounds`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `Single-Player Blackjack` be split into smaller, more focused modules?**
  _Cohesion score 0.05510388437217705 - nodes in this community are weakly interconnected._