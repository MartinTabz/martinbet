# Graph Report - martinbet  (2026-12-01)

## Corpus Check
- 260 files · ~136,320 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 4, .example 2, .css 1)

## Summary
- 2247 nodes · 5209 edges · 140 communities (98 shown, 42 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 102 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6ea7a765`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- game/src/crash.ts
- FakeStore
- game/src/blackjack.ts
- PokerRooms
- BjTable.tsx
- Plinko.tsx
- drandUrl
- Web Dependencies
- Game Server Dependencies
- Mines.tsx
- Shared/Game TS Config
- BjtVerify.tsx
- Docker Compose Deploy
- Web TS Config
- game/src/index.ts
- 20261129000000_init.sql
- Shared Package Manifest
- Provably Fair Design Docs
- Deploy & Decisions Docs
- Auth & Infra Plan Docs
- Monorepo Scripts
- play
- Project Overview Docs
- fair.test.ts
- useGame
- events.ts
- Blackjack Table Arch Docs
- healthcheck
- Admin.tsx
- shared/src/poker.ts
- Blackjack Table Rules
- pnpm Workspace
- Refund & Recovery Model
- Game Deploy Script
- Dice.tsx
- Bundle optimizer
- Animation Audit Playbook
- BjTable
- game/src/poker.ts
- shared/src/index.ts
- PokerTable
- Common Compose Mistakes: Before and After
- Mocking
- Core guidance
- Changelog
- web
- Tailwind Engineering Playbook
- Test API
- Lobby.tsx
- Expect API
- Code Coverage
- Eval: docker-compose-patterns
- Supabase
- Vi Utilities
- Describe API
- .playHand
- Changelog
- vitest/SKILL.md
- Test Filtering
- Networks
- Writing Guidelines for Postgres References
- Test Environments
- Type Testing
- Commands
- Crash.tsx
- Snapshot Testing
- Lifecycle Hooks
- game/src/bjtable.ts
- next
- gen-dice-sounds.py
- Projects
- Concurrency & Parallelism
- dependencies
- Blackjack.tsx
- Kč + Texas Hold'em poker – plán
- Health check patterns for common services
- clsx
- src/proxy.ts
- poker/Preview.tsx
- Verification Runbook for Generated Compose Files
- next-dev-loop
- Configuration
- skill.yaml
- Section Definitions
- Tailwind 4 Docs
- Test Context & Fixtures
- UserError
- Reporters
- Benchmarking (v5)
- login/page.tsx
- interface
- Test Tags (4.1+)
- game/tsconfig.json
- shared/tsconfig.json
- Supabase Postgres Best Practices
- game/src/dice.ts
- PokerVerify.tsx
- app/layout.tsx
- verify-compose.sh
- advanced-full-text-search.md
- advanced-jsonb-indexing.md
- conn-idle-timeout.md
- conn-limits.md
- conn-pooling.md
- conn-prepared-statements.md
- data-batch-inserts.md
- data-n-plus-one.md
- data-pagination.md
- data-upsert.md
- lock-advisory.md
- lock-deadlock-prevention.md
- lock-short-transactions.md
- lock-skip-locked.md
- monitor-explain-analyze.md
- monitor-pg-stat-statements.md
- monitor-vacuum-analyze.md
- query-composite-indexes.md
- query-covering-indexes.md
- query-index-types.md
- query-missing-indexes.md
- query-partial-indexes.md
- schema-constraints.md
- schema-data-types.md
- schema-foreign-key-indexes.md
- schema-lowercase-identifiers.md
- schema-partitioning.md
- schema-primary-keys.md
- security-privileges.md
- security-rls-basics.md
- security-rls-performance.md
- _template.md
- gotchas.md
- GENERATION.md
- CLAUDE.md
- poker-db.ts
- Deposit.tsx
- scripts

## God Nodes (most connected - your core abstractions)
1. `play()` - 102 edges
2. `useGame` - 89 edges
3. `UserError` - 57 edges
4. `sql` - 56 edges
5. `react` - 55 edges
6. `next` - 54 edges
7. `clsx` - 51 edges
8. `lucide-react` - 43 edges
9. `Card` - 39 edges
10. `martins()` - 39 edges

## Surprising Connections (you probably didn't know these)
- `apps/game – Node.js + Socket.IO game server` --semantically_similar_to--> `game server (Node.js, Docker on Hostinger VPS, game.martinbet.lol)`  [INFERRED] [semantically similar]
  README.md → docs/PLAN.md
- `apps/web – Next.js UI on Vercel` --semantically_similar_to--> `web (Next.js on Vercel, martinbet.lol)`  [INFERRED] [semantically similar]
  README.md → docs/PLAN.md
- `TableRow` --references--> `PokerCurrency`  [EXTRACTED]
  apps/game/src/poker-db.ts → packages/shared/src/poker.ts
- `setup()` --indirect_call--> `cardFromIndex()`  [INFERRED]
  apps/game/src/bjtable.test.ts → packages/shared/src/blackjack.ts
- `submit()` --indirect_call--> `parseMartin()`  [INFERRED]
  apps/web/src/components/poker/CreateRoomDialog.tsx → packages/shared/src/money.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Blackjack table architecture across shared, DB, server and web layers** — docs_blackjack_stul_shared_bjtable, docs_blackjack_stul_migration, docs_blackjack_stul_game_bjtable, docs_blackjack_stul_bjt_socket_room, docs_blackjack_stul_web_store [EXTRACTED 1.00]
- **Blackjack table fairness flow: own seed chain + drand → card derivation → browser verification** — docs_blackjack_stul_blackjack_seed_chain, docs_plan_drand, docs_blackjack_stul_card_derivation, docs_blackjack_stul_fairness_verify [EXTRACTED 1.00]
- **Gold crown brand identity assets** — apps_web_public_crown_crown_badge, apps_web_public_logo_martinbet_logo, apps_web_src_app_icon_app_favicon, apps_web_public_logo_gold_crown_brand_mark [EXTRACTED 1.00]
- **Provably fair pipeline: CSPRNG server seed + hash chain + drand → HMAC outcome → verification** — docs_plan_server_seed_csprng, docs_plan_hash_chain, docs_plan_drand, docs_plan_roulette_outcome_formula, docs_plan_round_verification [EXTRACTED 1.00]

## Communities (140 total, 42 thin omitted)

### Community 0 - "game/src/crash.ts"
Cohesion: 0.09
Nodes (23): ChainGame, ChainSeed, createChain(), seedAt(), seedFor(), sha(), takeNextSeed(), Bet (+15 more)

### Community 1 - "FakeStore"
Cohesion: 0.20
Nodes (3): deckOf(), FakeStore, setup()

### Community 2 - "game/src/blackjack.ts"
Cohesion: 0.22
Nodes (21): action(), advance(), afterPeek(), debit(), draw(), endOnBlackjack(), finishIfDone(), games (+13 more)

### Community 3 - "PokerRooms"
Cohesion: 0.15
Nodes (6): main(), poker, pokerRoom(), pushLobby(), cancelOpenHands(), PokerRooms

### Community 4 - "BjTable.tsx"
Cohesion: 0.08
Nodes (51): BlackjackTablePage(), metadata, Page(), base(), c(), frozen(), hand(), loop() (+43 more)

### Community 5 - "Plinko.tsx"
Cohesion: 0.07
Nodes (53): drop(), nextSeed(), nextSeeds, queues, settle(), sha(), state(), verify() (+45 more)

### Community 6 - "drandUrl"
Cohesion: 0.53
Nodes (5): fetchDrand(), sleep(), DRAND, drandRoundTime(), drandUrl()

### Community 8 - "Web Dependencies"
Cohesion: 0.16
Nodes (16): devDependencies, tailwindcss@^4.3.5, @tailwindcss/postcss@^4.3.5, @types/node@^24, @types/react@^19, @types/react-dom@^19, typescript@5.9.3, @types/node (+8 more)

### Community 9 - "Game Server Dependencies"
Cohesion: 0.08
Nodes (32): dependencies, jose@^6.2.18, @martinbet/shared@workspace:*, postgres@^4.1.1, socket.io@^4.8.4, zod@^4.6.7, devDependencies, esbuild@^0.27.0 (+24 more)

### Community 10 - "Mines.tsx"
Cohesion: 0.05
Nodes (69): cashout(), Game, games, nextSeed(), nextSeeds, persist(), pgArray(), restore() (+61 more)

### Community 11 - "Shared/Game TS Config"
Cohesion: 0.14
Nodes (13): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, noUncheckedIndexedAccess (+5 more)

### Community 12 - "BjtVerify.tsx"
Cohesion: 0.17
Nodes (19): json(), verify(), restore(), verify(), BjtVerify(), CardChip(), RESULT, BjVerify() (+11 more)

### Community 14 - "Docker Compose Deploy"
Cohesion: 0.10
Nodes (20): context, dockerfile, ALLOWED_ORIGINS, PORT, build, env_file, environment, image (+12 more)

### Community 15 - "Web TS Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 16 - "game/src/index.ts"
Cohesion: 0.08
Nodes (28): jwks, loadMe(), verifyToken(), bjtStore, lastSent, recentChat(), Row, sendChat() (+20 more)

### Community 17 - "20261129000000_init.sql"
Cohesion: 0.06
Nodes (44): ledger_deposit_idx, ledger_user_idx, on_auth_user_created, on_auth_user_updated, public.handle_new_user(), public.handle_user_updated(), public.ledger, public.profiles (+36 more)

### Community 18 - "Shared Package Manifest"
Cohesion: 0.15
Nodes (15): devDependencies, @types/node@^24, typescript@5.9.3, vitest@^5.1.2, exports, @types/node, typescript, vitest (+7 more)

### Community 19 - "Provably Fair Design Docs"
Cohesion: 0.18
Nodes (14): Blackjack seed chain (seed_chains.game = 'blackjack') + drand, Card derivation: floor(f(n)×52) from HMAC_SHA256(serverSeed, drand-roundId:i), Blackjack table fairness check (/ferovost?bjstul=ID), DB tables (profiles, wallets, ledger, seed_chains, roulette_rounds, roulette_bets), drand public randomness beacon (League of Entropy), SHA256 hash chain commit (seeds used backwards, terminal hash published), Roulette payouts & 6.67% house edge (red/black 2×, green 14×), Milestones (foundation → accounts → roulette server/UI → fairness → polish → Mines) (+6 more)

### Community 21 - "Deploy & Decisions Docs"
Cohesion: 0.18
Nodes (11): Blackjack table deploy steps (psql migration, deploy:game, push web), Migration 20261201010000_blackjack_table.sql (blackjack_rounds, blackjack_bets), Bet limits 1 – 100 000 Martinů, Decisions of 29. 11. 2026, pnpm deploy:game (build on VPS, no GitHub Actions), Drizzle ORM (planned, later dropped), Fake payment gateway deposits (max 10 000 Martinů per rolling hour), First logged-in user becomes admin (+3 more)

### Community 22 - "Auth & Infra Plan Docs"
Cohesion: 0.22
Nodes (9): Closed login: Discord via Supabase Auth + admin approval (pending), game server (Node.js, Docker on Hostinger VPS, game.martinbet.lol), Roulette (first game), Roulette socket events (roulette:*, wallet:balance, presence:count), Roulette state machine (IDLE→BETTING 15 s→ROLLING→RESULT), Socket.IO with shared typed events, Game server auth via Supabase JWT verified with JWKS, Supabase (Postgres + Auth, EU) (+1 more)

### Community 23 - "Monorepo Scripts"
Cohesion: 0.18
Nodes (10): name, packageManager, private, scripts, build, deploy:game, dev:game, dev:web (+2 more)

### Community 24 - "play"
Cohesion: 0.10
Nodes (45): metadata, PokerRoomPage(), ActionBar(), BuyInDialog(), Center(), Info(), Modal, MyControls() (+37 more)

### Community 25 - "Project Overview Docs"
Cohesion: 0.24
Nodes (8): Martin currency (bigint cents, Czech pluralization), MartinBet project plan, pnpm monorepo (apps/web, apps/game, packages/shared), web (Next.js on Vercel, martinbet.lol), Web pages (/, /login, /profil, /ferovost, /admin), apps/web – Next.js UI on Vercel, MartinBet (README), packages/shared – shared types, provably fair logic, Martin formatting

### Community 26 - "fair.test.ts"
Cohesion: 0.12
Nodes (15): BetError, Roulette, RouletteEvents, Round, sleep(), GameStore, Color, BetView (+7 more)

### Community 27 - "useGame"
Cohesion: 0.09
Nodes (33): HomePage(), metadata, metadata, ProfilePage(), Profile(), REASON, Stat(), Page() (+25 more)

### Community 28 - "events.ts"
Cohesion: 0.11
Nodes (27): sql, adminUpdate(), adminUsers(), allowlist(), allowlistAdd(), allowlistRemove(), chains(), deposit() (+19 more)

### Community 29 - "Blackjack Table Arch Docs"
Cohesion: 0.29
Nodes (8): Socket events bjt:* and room bjt (apps/game/src/index.ts), /dev-preview/blackjack-stul (no-login UI preview), apps/game/src/bjtable.ts (seats, round FSM, timers, money, recovery), Insurance (dealer ace, 10 s, half bet, pays 2:1), Blackjack round state machine (idle→betting→locked→dealing→insurance→playing→dealer→settled), packages/shared/src/bjtable.ts (table view types, actions, hand evaluation), Blackjack table tests (vitest shared + full table simulation with fake DB/drand), apps/web/src/lib/game/bjtable.ts zustand store + components/bjtable

### Community 30 - "healthcheck"
Cohesion: 0.06
Nodes (37): context, dockerfile, condition, healthcheck, image, restart, volumes, condition (+29 more)

### Community 31 - "Admin.tsx"
Cohesion: 0.15
Nodes (12): Admin(), Balance(), BalanceDialog(), IconAction(), Patch, PRESETS, STATUS, StatusBadge() (+4 more)

### Community 32 - "shared/src/poker.ts"
Cohesion: 0.11
Nodes (38): Suit, canAct(), clockwise(), evaluatePoker(), hi(), live(), needsAction(), nextToAct() (+30 more)

### Community 33 - "Blackjack Table Rules"
Cohesion: 0.33
Nodes (6): 10 s per decision, auto Stand on timeout, Round opened by first bet + 10 s betting window, Blackjack rules (infinite deck, 3:2, dealer stands on 17, one split), Blackjack stůl (multiplayer blackjack table), Seat leaving, 20 s disconnect release, kick after 3 rounds without bet, Table rules: 1 table, 3 seats, max 2 seats per player, everything public

### Community 34 - "pnpm Workspace"
Cohesion: 0.40
Nodes (4): allowBuilds, esbuild, minimumReleaseAgeExclude, packages

### Community 39 - "Dice.tsx"
Cohesion: 0.06
Nodes (26): DicePage(), metadata, AutoRule, Dice(), auto(), landSound(), manual(), onMain() (+18 more)

### Community 40 - "Bundle optimizer"
Cohesion: 0.08
Nodes (22): Client dependencies, Discover emitted modules, Trace findings, Validate candidates, Duplicate browser dependency, Fix patterns, Lazy interaction feature, Other attributed assets (+14 more)

### Community 41 - "Animation Audit Playbook"
Cohesion: 0.08
Nodes (22): 1. Purpose & frequency, 2. Easing & duration, 3. Physicality & origin, 4. Interruptibility, 5. Performance, 6. Accessibility, 7. Cohesion & tokens, 8. Missed opportunities (+14 more)

### Community 42 - "BjTable"
Cohesion: 0.13
Nodes (6): BjTable, BjtEvents, BjtStore, sleep(), UserError, bjtTotal()

### Community 43 - "game/src/poker.ts"
Cohesion: 0.13
Nodes (16): ACTIONS, Hand, PokerEvents, PokerSeatRow, Seat, PokerStore, PublicUser, PkHand (+8 more)

### Community 44 - "shared/src/index.ts"
Cohesion: 0.13
Nodes (23): Face(), PlayingCard(), CHIP, Chip(), Chips(), chips(), slotOf(), Spot (+15 more)

### Community 46 - "Common Compose Mistakes: Before and After"
Cohesion: 0.09
Nodes (22): 1. Missing health checks on database dependencies, 2. Using `latest` tag, 3. Hardcoded secrets in compose.yaml, 4. Bind mount for database data, 5. Legacy filename, 6. Development settings in the base Compose file, 7. No restart policy, Bad (+14 more)

### Community 47 - "Mocking"
Cohesion: 0.09
Nodes (23): Async Timer Methods, Auto-advancing and Tick Modes, Auto-Cleanup with `using`, Auto-mock with Spy, Clearing Mocks, Conditional Mocking with vi.when (v5), Config Auto-Reset, Dynamic Mocking (vi.doMock) (+15 more)

### Community 48 - "Core guidance"
Cohesion: 0.09
Nodes (21): Assets, Checks, Compose Watch, Core guidance, Dependency modeling, Destructive commands, Development overrides, Do not use this skill when (+13 more)

### Community 49 - "Changelog"
Cohesion: 0.10
Nodes (20): [0.1.3](https://github.com/supabase/agent-skills/compare/v0.1.2...v0.1.3) (2026-06-02), [0.1.4](https://github.com/supabase/agent-skills/compare/v0.1.3...v0.1.4) (2026-06-05), [0.1.5](https://github.com/supabase/agent-skills/compare/v0.1.4...v0.1.5) (2026-07-10), [0.1.6](https://github.com/supabase/agent-skills/compare/v0.1.5...supabase-v0.1.6) (2026-07-30), [0.1.7](https://github.com/supabase/agent-skills/compare/v0.1.6...supabase-v0.1.7) (2026-08-12), [0.1.8](https://github.com/supabase/agent-skills/compare/v0.1.7...supabase-v0.1.8) (2026-09-24), [0.1.9](https://github.com/supabase/agent-skills/compare/v0.1.8...supabase-v0.1.9) (2026-09-28), Bug Fixes (+12 more)

### Community 50 - "web"
Cohesion: 0.10
Nodes (19): context, dockerfile, target, ports, ports, watch, LOG_LEVEL, NODE_ENV (+11 more)

### Community 51 - "Tailwind Engineering Playbook"
Cohesion: 0.10
Nodes (19): `@apply`, Arbitrary values, Component classes, Core mindset, Custom utilities, Custom variants, Default workflow, File organization (+11 more)

### Community 52 - "Test API"
Cohesion: 0.10
Nodes (20): Async Tests, Basic Test, Benchmarks (v5), Concurrent Tests, Custom Test with Fixtures, Failing Tests, Focus Tests, Key Points (+12 more)

### Community 53 - "Lobby.tsx"
Cohesion: 0.18
Nodes (16): metadata, PokerLobbyPage(), CreateRoomDialog(), submit(), Field(), CurrencyBadge(), seatSpot(), Lobby() (+8 more)

### Community 54 - "Expect API"
Cohesion: 0.11
Nodes (18): Assertion Count, Asymmetric Matchers, Basic Assertions, Chai-Style Spy Assertions (4.1+), Conditional Mock Exhaustion (v5), Error Assertions, Expect API, `expect.unreachable` (+10 more)

### Community 55 - "Code Coverage"
Cohesion: 0.11
Nodes (18): CI Integration, Code Coverage, Configuration, Coverage with Sharding, Ignoring Code, Istanbul, Istanbul, Key Points (+10 more)

### Community 56 - "Eval: docker-compose-patterns"
Cohesion: 0.11
Nodes (17): Eval: docker-compose-patterns, Expected behaviors, Expected behaviors, Expected behaviors, Expected behaviors, Must not, Must not, Must not (+9 more)

### Community 57 - "Supabase"
Cohesion: 0.11
Nodes (15): Fix suggestion, Source, What happened, Skill Feedback, Steps, Core Principles, Debugging, Making and Committing Schema Changes (+7 more)

### Community 58 - "Vi Utilities"
Cohesion: 0.11
Nodes (18): Assertion Helpers — vi.defineHelper (4.1+), Conditional Mocking — vi.when (v5), Dynamic Mocking, Fake Timers, Global/Env Mocking, Global Mock Management, Hoisted Code, Key Points (+10 more)

### Community 59 - "Describe API"
Cohesion: 0.11
Nodes (17): Basic Usage, Concurrent Suites, Describe API, describe.each, describe.for, Focus Suites, Hooks in Suites, Key Points (+9 more)

### Community 60 - ".playHand"
Cohesion: 0.24
Nodes (3): PokerStore, sleep(), PokerConfig

### Community 61 - "Changelog"
Cohesion: 0.12
Nodes (16): [1.2.0](https://github.com/supabase/agent-skills/compare/v1.1.1...v1.2.0) (2026-06-02), [1.3.0](https://github.com/supabase/agent-skills/compare/v1.2.0...v1.3.0) (2026-06-05), [1.4.0](https://github.com/supabase/agent-skills/compare/v1.3.0...v1.4.0) (2026-07-10), [1.5.0](https://github.com/supabase/agent-skills/compare/supabase-postgres-best-practices-v1.4.0...supabase-postgres-best-practices-v1.5.0) (2026-07-30), [1.6.0](https://github.com/supabase/agent-skills/compare/supabase-postgres-best-practices-v1.5.0...supabase-postgres-best-practices-v1.6.0) (2026-07-30), Bug Fixes, Bug Fixes, Bug Fixes (+8 more)

### Community 62 - "vitest/SKILL.md"
Cohesion: 0.21
Nodes (3): Advanced, Core, Features

### Community 63 - "Test Filtering"
Cohesion: 0.12
Nodes (17): By File Path, By Test Name, Changed Files, CLI Filtering, Combining Filters, Environment-based Filtering, Focus Tests (.only), Include/Exclude Patterns (+9 more)

### Community 64 - "Networks"
Cohesion: 0.12
Nodes (15): Anonymous volumes, Bind mounts, Custom networks for isolation, Default network, Excluding node_modules from bind mounts, External networks, Named volumes, Network aliases (+7 more)

### Community 65 - "Writing Guidelines for Postgres References"
Cohesion: 0.12
Nodes (15): 1. Concrete Transformation Patterns, 2. Error-First Structure, 3. Quantified Impact, 4. Self-Contained Examples, 5. Semantic Naming, Code Example Standards, Comments, Impact Level Guidelines (+7 more)

### Community 66 - "Test Environments"
Cohesion: 0.12
Nodes (15): Available Environments, Browser Mode (Separate from Environments), Configuration, CSS and Assets, Custom Environment, Environment with VM, Fixing External Dependencies, happy-dom Environment (+7 more)

### Community 67 - "Type Testing"
Cohesion: 0.12
Nodes (16): assertType, Branded Types, Configuration, Equality vs Matching, expectTypeOf API, Function Types, Generic Types, Key Points (+8 more)

### Community 68 - "Commands"
Cohesion: 0.12
Nodes (16): Command Line Interface, Commands, Common Options, Key Points, Package.json Scripts, Sharding for CI, `vitest`, `vitest bench` (+8 more)

### Community 69 - "Crash.tsx"
Cohesion: 0.07
Nodes (64): CrashPage(), metadata, CrashVerify(), Page(), NAMES, Preview(), sleep(), user() (+56 more)

### Community 70 - "Snapshot Testing"
Cohesion: 0.13
Nodes (15): Basic Snapshot, Concurrent Test Snapshots, Custom Serializers, Custom Snapshot Matchers (4.1+), Error Snapshots, File Snapshots, Inline Snapshots, Key Points (+7 more)

### Community 71 - "Lifecycle Hooks"
Cohesion: 0.13
Nodes (14): Around Hooks, aroundAll, Basic Hooks, Cleanup Return Pattern, Concurrent Test Hooks, Extended Test Hooks, Hook Execution Order, Hook Timeout (+6 more)

### Community 72 - "game/src/bjtable.ts"
Cohesion: 0.14
Nodes (26): ACTIONS, BjtSettleBet, Play, Round, Seat, A, B, C (+18 more)

### Community 73 - "next"
Cohesion: 0.20
Nodes (12): nextConfig, Allowlist(), AdminPage(), metadata, AppLayout(), GET(), POST(), RoomLayout() (+4 more)

### Community 74 - "gen-dice-sounds.py"
Cohesion: 0.13
Nodes (14): clone_repo(), main(), run(), update_repo(), write_source_file(), add(), bell(), clack() (+6 more)

### Community 75 - "Projects"
Cohesion: 0.14
Nodes (14): Basic Projects Setup, Browser + Node Projects, Different Environments, Global Setup per Project, Key Points, Monorepo Pattern, Per-Project Pool & Isolation (v4), Project-Specific Dependencies (+6 more)

### Community 76 - "Concurrency & Parallelism"
Cohesion: 0.14
Nodes (14): Bail on Failure, CI Example (GitHub Actions), Concurrency & Parallelism, Concurrent Tests, File Parallelism, Isolation, Key Points, Max Concurrency (+6 more)

### Community 77 - "dependencies"
Cohesion: 0.14
Nodes (14): dependencies, clsx@^2.1.1, lucide-react@^1.84.0, @martinbet/shared@workspace:*, next@16.4.6, react@19.3.1, react-dom@19.3.1, socket.io-client@^4.8.4 (+6 more)

### Community 78 - "Blackjack.tsx"
Cohesion: 0.10
Nodes (34): Game, BlackjackPage(), metadata, ActionButton(), applyEvent(), Blackjack(), act(), animate() (+26 more)

### Community 79 - "Kč + Texas Hold'em poker – plán"
Cohesion: 0.15
Nodes (12): 1. Druhá měna „Kč“, 2. Poker – pravidla, 3. Místnosti, 4. Stránky, 5. Férovost (provably fair), 6. Peníze, 7. Architektura, 8. Testy (+4 more)

### Community 80 - "Health check patterns for common services"
Cohesion: 0.17
Nodes (11): depends_on conditions, Elasticsearch, Health check patterns for common services, Init containers pattern, MongoDB, MySQL / MariaDB, PostgreSQL, RabbitMQ (+3 more)

### Community 81 - "clsx"
Cohesion: 0.10
Nodes (32): dynamic, metadata, WaitingPage(), PlinkoIcon(), AccountMenu(), AppShell(), Chat(), send() (+24 more)

### Community 82 - "src/proxy.ts"
Cohesion: 0.21
Nodes (10): @supabase/ssr@^0.12.7, Crown Badge Icon (crown.svg), Gold Crown Brand Mark, MartinBet Wordmark Logo (logo.svg), App Favicon (app/icon.svg), PUBLIC_PATHS, updateSession(), config (+2 more)

### Community 83 - "poker/Preview.tsx"
Cohesion: 0.38
Nodes (10): Page(), c(), config(), NAMES, Preview(), room(), seat(), table() (+2 more)

### Community 84 - "Verification Runbook for Generated Compose Files"
Cohesion: 0.18
Nodes (10): 1. Syntax and schema validation, 2. Health check presence, 3. Dependency ordering, 4. Volume definitions, 5. Environment variables and secrets, 6. Published ports and host mounts, 7. Image tags, 8. Runtime verification (+2 more)

### Community 85 - "next-dev-loop"
Cohesion: 0.18
Nodes (10): after the edit — verify, before the edit — narrow the scope, gotchas, loop, next-dev-loop, preflight, reference, Report Next.js friction (+2 more)

### Community 86 - "Configuration"
Cohesion: 0.18
Nodes (11): Basic Setup, Common Options, Conditional Configuration, Configuration, Key Points, Merging Configs, Projects (Monorepos), Using with Existing Vite Config (+3 more)

### Community 87 - "skill.yaml"
Cohesion: 0.20
Nodes (9): delegates_to, description, do_not_use_when, id, owns, schema, title, use_when (+1 more)

### Community 88 - "Section Definitions"
Cohesion: 0.20
Nodes (9): 1. Query Performance (query), 2. Connection Management (conn), 3. Security & RLS (security), 4. Schema Design (schema), 5. Concurrency & Locking (lock), 6. Data Access Patterns (data), 7. Monitoring & Diagnostics (monitor), 8. Advanced Features (advanced) (+1 more)

### Community 89 - "Tailwind 4 Docs"
Cohesion: 0.20
Nodes (9): Common entry points, Initialization (required once per install), MDX handling, Migration checklist, Overview, Quick start, References map, Tailwind 4 Docs (+1 more)

### Community 90 - "Test Context & Fixtures"
Cohesion: 0.20
Nodes (10): Built-in Context, Composing & Hooks, Custom Fixtures — Builder Pattern (4.1+, recommended), Fixture Options, Fixture Scopes (3.2+), Injected Fixtures (per-project values), Key Points, Object Syntax (Playwright-compatible) (+2 more)

### Community 91 - "UserError"
Cohesion: 0.12
Nodes (9): PokerHandPlayer, [A, B, C], CONFIG, FakeStore, setup(), act(), until(), U (+1 more)

### Community 92 - "Reporters"
Cohesion: 0.22
Nodes (8): Blob & Merge (CI/sharding), Built-in Reporters, Default Selection, HTML Report (v5 paths), JUnit Templating, Key Points, Output Files, Reporters

### Community 94 - "Benchmarking (v5)"
Cohesion: 0.25
Nodes (8): Benchmarking (v5), Comparing Implementations, Custom Provider (experimental), Defining & Running, Key Points, Stability Notes, Storing & Replaying Baselines, v5 Migration

### Community 95 - "login/page.tsx"
Cohesion: 0.43
Nodes (5): DiscordButton(), login(), LoginPage(), metadata, createClient()

### Community 96 - "interface"
Cohesion: 0.29
Nodes (6): interface, default_prompt, display_name, short_description, policy, allow_implicit_invocation

### Community 97 - "Test Tags (4.1+)"
Cohesion: 0.29
Nodes (7): Applying Tags, Checking the Filter at Runtime, Defining Tags, Filtering by Tag, Key Points, Option conflict resolution, Test Tags (4.1+)

### Community 98 - "game/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, types, extends, include, ../../tsconfig.base.json

### Community 99 - "shared/tsconfig.json"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, types, extends, include, ../../tsconfig.base.json

### Community 100 - "Supabase Postgres Best Practices"
Cohesion: 0.33
Nodes (5): How to Use, References, Rule Categories by Priority, Supabase Postgres Best Practices, When to Apply

### Community 101 - "game/src/dice.ts"
Cohesion: 0.08
Nodes (43): bet(), nextSeed(), nextSeeds, queues, settle(), sha(), state(), verify() (+35 more)

### Community 102 - "PokerVerify.tsx"
Cohesion: 0.40
Nodes (5): PokerVerify(), same(), pokerDeal(), pokerDeck(), pokerMessage()

### Community 103 - "app/layout.tsx"
Cohesion: 0.33
Nodes (3): metadata, montserrat, viewport

### Community 142 - "poker-db.ts"
Cohesion: 0.21
Nodes (9): closeTable(), col(), createTable(), json(), loadTables(), pokerStore, TableRow, toConfig() (+1 more)

### Community 149 - "Deposit.tsx"
Cohesion: 0.24
Nodes (6): Deposit(), pay(), FakeCard(), Step, DepositPage(), metadata

### Community 151 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, start, typecheck

## Knowledge Gaps
- **16 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `Roulette payouts & 6.67% house edge (red/black 2×, green 14×)`, `Milestones (foundation → accounts → roulette server/UI → fairness → polish → Mines)`, `RLS: browser read-only, writes only by game server / admin actions` (+11 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 900 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **42 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `next` to `BjTable.tsx`, `Plinko.tsx`, `Web Dependencies`, `Mines.tsx`, `Deposit.tsx`, `play`, `useGame`, `Admin.tsx`, `Dice.tsx`, `Lobby.tsx`, `Crash.tsx`, `dependencies`, `Blackjack.tsx`, `clsx`, `src/proxy.ts`, `poker/Preview.tsx`, `login/page.tsx`, `game/src/dice.ts`, `app/layout.tsx`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `Roulette payouts & 6.67% house edge (red/black 2×, green 14×)` to the rest of the system?**
  _16 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `game/src/crash.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08503401360544217 - nodes in this community are weakly interconnected._
- **Why does `UserError` connect `BjTable` to `game/src/crash.ts`, `FakeStore`, `game/src/blackjack.ts`, `PokerRooms`, `Crash.tsx`, `game/src/dice.ts`, `Plinko.tsx`, `game/src/bjtable.ts`, `Mines.tsx`, `game/src/poker.ts`, `BjtVerify.tsx`, `PokerTable`, `poker-db.ts`, `game/src/index.ts`, `UserError`, `events.ts`?**
  _High betweenness centrality (0.015) - this node is a cross-community bridge._
- **Should `BjTable.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.08087431693989071 - nodes in this community are weakly interconnected._
- **Why does `useGame` connect `useGame` to `BjTable.tsx`, `game/src/dice.ts`, `Crash.tsx`, `Plinko.tsx`, `PokerVerify.tsx`, `next`, `Mines.tsx`, `Dice.tsx`, `BjtVerify.tsx`, `shared/src/index.ts`, `Blackjack.tsx`, `clsx`, `poker/Preview.tsx`, `Deposit.tsx`, `Lobby.tsx`, `play`, `Admin.tsx`?**
  _High betweenness centrality (0.014) - this node is a cross-community bridge._
- **Should `Plinko.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07086197778952935 - nodes in this community are weakly interconnected._