# Graph Report - martinbet  (2026-12-25)

## Corpus Check
- 279 files · ~155,242 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 4, .example 2, .css 1)

## Summary
- 2664 nodes · 6367 edges · 157 communities (144 shown, 13 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 199 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2565cdfc`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Dice Game
- PokerRoom.tsx
- web/package.json
- Architecture & Plan Docs
- AppShell.tsx
- Roulette UI
- Blackjack Table UI
- Blackjack Table Shared Logic
- Compose Web App Example
- Blackjack Table Server
- Roulette Server
- clsx
- Poker Hand Engine
- Game Server Dependencies
- Python Helper Scripts
- supabase-postgres-best-practices/SKILL.md
- Game Server Entry & Auth
- Socket Event Types
- Compose Skill Concepts
- supabase/CHANGELOG.md
- Poker Table Layout
- Vitest Hooks & Tags
- Blackjack Solo Server
- Wallet Chat & Allowlist
- Crash Server Loop
- parseMartin
- Postgres Connection Management
- Vitest Skill Overview
- Poker Table Server
- Postgres Index Diagnostics
- Vitest Coverage
- Admin Panel
- next
- shared/src/index.ts
- Common Compose Mistakes
- Vitest CLI
- Provably Fair Core
- game/src/mines.ts
- Plinko.tsx
- ref_vitest
- Blackjack.tsx
- Docker Compose Deploy
- Compose Dev Override
- Supabase Skill Changelog
- Postgres Index Types & Vacuum
- Vitest Environments
- Test API
- game/poker.ts
- Postgres Locking & Transactions
- Tailwind 4 Concepts
- Tailwind Engineering Playbook
- Lobby.tsx
- Vitest Type Testing
- UserError
- Web TS Config
- Blackjack Table Design Docs
- Compose Skill Evals
- Supabase Migrations & MCP
- Vitest Vi Utilities
- Vitest Reporters & Sharding
- FakeStore
- roulette.ts
- Postgres Reference Guidelines
- Vitest Mocking Concepts
- Vitest Describe API
- Vitest Test Filtering
- Vitest Timers & Dates
- Poker Lobby & Preview
- POKER.md
- Postgres Skill Changelog
- Row Level Security
- Vitest Snapshots
- Seed Chains & DB
- Core DB Schema
- Shared Package Manifest
- Compose Volumes & Networks
- Vitest Expect API
- dependencies
- Blackjack Table Preview
- Motion Advisor Skill
- Vitest Projects
- Poker Hand Lifecycle
- Base TS Config
- Primary Keys & Data Types
- Poker Server Types
- Compose Core Guidance
- Blackjack Table Test Store
- game/src/poker.test.ts
- Supabase Security Checklist
- Poker DB Layer
- Card
- Poker Plan (Czech)
- Compose Startup Order
- Motion Rules
- Improve Animations Workflow
- Vitest Configuration
- roulette.test.ts
- Monorepo Scripts
- Compose Verification Runbook
- Compose Skill Manifest
- Bundle Optimizer Concepts
- Bundle Optimizer Workflow
- Next Dev Loop Steps
- Vitest Fixtures
- Animation Audit Playbook
- Client Dependency Analysis
- Next Dev Loop Concepts
- Tailwind 4 Docs Skill
- Vitest Expect Extensions
- Socket & Discord Login
- Poker Rules & Refunds
- Vitest Benchmarking
- Blackjack seed chain (seed_chains.game = 'blackjack') + drand
- FakeDb
- Compose Skill Interface
- Compose Verify Script
- Bundle Graph Methods
- Advisory Locks & Queues
- Vitest Test Tags
- Game TS Config
- Shared TS Config
- Allowlist & Chat Schema
- game/src/crash.test.ts
- Postgres Identifier Naming
- vitest/SKILL.md
- Root Layout
- Graphify Project Rules
- Bundle Fix Patterns
- Composite Indexes
- saysNothing
- Vitest Module Mocking
- pnpm Workspace
- Crash DB Schema
- Blackjack Table DB Schema
- Tailwind Docs Source
- Mines DB Schema
- Blackjack DB Schema
- Plinko DB Schema
- Dice DB Schema
- Game Deploy Script
- server.ts
- Index JSONB Columns for Efficient Querying
- Logo
- Use Covering Indexes to Avoid Table Lookups
- RLS in Exposed Schemas
- features-coverage.md
- .view
- Add Constraints Safely in Migrations
- Supabase Postgres Best Practices
- BjtView
- scripts
- Code Example Standards
- Use UPSERT for Insert-or-Update Operations
- Gold Crown Brand Mark

## God Nodes (most connected - your core abstractions)
1. `play()` - 101 edges
2. `useGame` - 89 edges
3. `UserError` - 70 edges
4. `react` - 56 edges
5. `sql` - 55 edges
6. `next` - 54 edges
7. `clsx` - 51 edges
8. `lucide-react` - 44 edges
9. `martins()` - 43 edges
10. `PokerTable` - 41 edges

## Surprising Connections (you probably didn't know these)
- `pokerDeck()` --implements--> `Fisher–Yates 52-card deck with HMAC rejection sampling`  [INFERRED]
  packages/shared/src/poker.ts → docs/POKER.md
- `Query the graph before grep or source reads` --semantically_similar_to--> `Ask the running app, not the codebase`  [INFERRED] [semantically similar]
  CLAUDE.md → .agents/skills/next-dev-loop/SKILL.md
- `Louvain/Leiden community detection on the import graph` --semantically_similar_to--> `graphify-out project knowledge graph`  [INFERRED] [semantically similar]
  .agents/skills/next-bundle-optimizer/references/graph-methods.md → CLAUDE.md
- `apps/game – Node.js + Socket.IO game server` --semantically_similar_to--> `game server (Node.js, Docker on Hostinger VPS, game.martinbet.lol)`  [INFERRED] [semantically similar]
  README.md → docs/PLAN.md
- `apps/web – Next.js UI on Vercel` --semantically_similar_to--> `web (Next.js on Vercel, martinbet.lol)`  [INFERRED] [semantically similar]
  README.md → docs/PLAN.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Gold crown brand identity assets** — apps_web_public_crown_crown_badge, apps_web_public_logo_martinbet_logo, apps_web_src_app_icon_app_favicon, apps_web_public_logo_gold_crown_brand_mark [EXTRACTED 1.00]
- **Provably fair pipeline: CSPRNG server seed + hash chain + drand → HMAC outcome → verification** — docs_plan_server_seed_csprng, docs_plan_hash_chain, docs_plan_drand, docs_plan_roulette_outcome_formula, docs_plan_round_verification [EXTRACTED 1.00]
- **Imperative Schema Change Workflow** — agents_skills_supabase_skill_option_b_imperative_migrations, agents_skills_supabase_skill_execute_sql, agents_skills_supabase_skill_database_advisors, agents_skills_supabase_skill_security_checklist, agents_skills_supabase_skill_supabase_db_pull [EXTRACTED 1.00]
- **RLS Bypass and Silent Failure Traps** — agents_skills_supabase_skill_security_invoker_views, agents_skills_supabase_skill_update_requires_select_policy, agents_skills_supabase_skill_auth_role_deprecation, agents_skills_supabase_skill_ownership_predicate_bola_idor, agents_skills_supabase_skill_using_and_with_check_on_update, agents_skills_supabase_skill_security_definer_functions [EXTRACTED 1.00]
- **Provably fair flow of the table games (seed chain + drand + browser verification)** — docs_blackjack_stul_blackjack_seed_chain, docs_blackjack_stul_card_derivation, docs_blackjack_stul_fairness_verify, docs_poker_poker_seed_chain, docs_poker_fisher_yates_deck, docs_poker_fairness_verify [EXTRACTED 1.00]
- **Ordered steps of the Tailwind abstraction ladder** — agents_skills_tailwind_4_docs_references_engineering_playbook_utilities_in_markup, agents_skills_tailwind_4_docs_references_engineering_playbook_theme_tokens, agents_skills_tailwind_4_docs_references_engineering_playbook_utility_directive, agents_skills_tailwind_4_docs_references_engineering_playbook_small_component_classes, agents_skills_tailwind_4_docs_references_engineering_playbook_apply_as_adapter [EXTRACTED 1.00]
- **Sharded CI run and report merge flow** — agents_skills_vitest_references_features_concurrency_sharding, agents_skills_vitest_references_features_reporters_blob_reporter, agents_skills_vitest_references_core_config_vitest_artifact_directory, agents_skills_vitest_references_core_cli_merge_reports, agents_skills_vitest_references_features_reporters_junit_and_json_reporters [EXTRACTED 1.00]
- **Ways to select which tests run** — agents_skills_vitest_references_features_filtering_testnamepattern, agents_skills_vitest_references_features_filtering_changed, agents_skills_vitest_references_features_filtering_since_last_run, agents_skills_vitest_references_features_filtering_last_failed, agents_skills_vitest_references_core_cli_vitest_related, agents_skills_vitest_references_features_test_tags_tagsfilter, agents_skills_vitest_references_core_test_api_test_modifiers, agents_skills_vitest_references_advanced_projects_test_projects [EXTRACTED 1.00]
- **Postgres Slow Query Diagnosis Workflow** — agents_skills_supabase_postgres_best_practices_references_monitor_pg_stat_statements_pg_stat_statements, agents_skills_supabase_postgres_best_practices_references_monitor_explain_analyze_explain_analyze, agents_skills_supabase_postgres_best_practices_references_monitor_vacuum_analyze_analyze, agents_skills_supabase_postgres_best_practices_references_query_missing_indexes_add_indexes_on_where_and_join_columns [INFERRED 0.75]
- **Postgres Index Design Strategies** — agents_skills_supabase_postgres_best_practices_references_query_missing_indexes_add_indexes_on_where_and_join_columns, agents_skills_supabase_postgres_best_practices_references_query_composite_indexes_composite_index, agents_skills_supabase_postgres_best_practices_references_query_covering_indexes_covering_index, agents_skills_supabase_postgres_best_practices_references_query_partial_indexes_partial_index, agents_skills_supabase_postgres_best_practices_references_query_index_types_choose_the_right_index_type_for_your_data, agents_skills_supabase_postgres_best_practices_references_schema_foreign_key_indexes_foreign_key_index [INFERRED 0.85]
- **Postgres Row Lock Concurrency Patterns** — agents_skills_supabase_postgres_best_practices_references_lock_deadlock_prevention_explicit_row_locking_in_id_order, agents_skills_supabase_postgres_best_practices_references_lock_deadlock_prevention_single_statement_atomic_update, agents_skills_supabase_postgres_best_practices_references_lock_short_transactions_external_calls_outside_transaction, agents_skills_supabase_postgres_best_practices_references_lock_skip_locked_atomic_claim_and_update [INFERRED 0.85]
- **Automatic test cleanup patterns** — agents_skills_vitest_references_core_hooks_lifecycle_hooks, agents_skills_vitest_references_core_hooks_around_hooks, agents_skills_vitest_references_core_hooks_ontestfinished, agents_skills_vitest_references_features_context_oncleanup, agents_skills_vitest_references_features_mocking_auto_cleanup_with_using, agents_skills_vitest_references_core_config_clearmocks [INFERRED 0.85]
- **Bundle deferral pipeline (export, communities, min-cut, lazy boundary, verify)** — agents_skills_next_bundle_optimizer_skill_next_analyze_export, agents_skills_next_bundle_optimizer_references_graph_methods_community_detection, agents_skills_next_bundle_optimizer_references_graph_methods_directed_min_cut, agents_skills_next_bundle_optimizer_references_fix_patterns_lazy_boundary, agents_skills_next_bundle_optimizer_skill_keep_only_improvements [INFERRED 0.95]
- **Postgres Connection Management Under Load** — agents_skills_supabase_postgres_best_practices_references_conn_idle_timeout_configure_idle_connection_timeouts, agents_skills_supabase_postgres_best_practices_references_conn_limits_set_appropriate_connection_limits, agents_skills_supabase_postgres_best_practices_references_conn_pooling_use_connection_pooling_for_all_applications, agents_skills_supabase_postgres_best_practices_references_conn_prepared_statements_use_prepared_statements_correctly_with_pooling [INFERRED 0.95]

## Communities (157 total, 13 thin omitted)

### Community 0 - "Dice Game"
Cohesion: 0.07
Nodes (60): bet(), nextSeed(), nextSeeds, queues, settle(), sha(), state(), verify() (+52 more)

### Community 1 - "PokerRoom.tsx"
Cohesion: 0.20
Nodes (21): BalanceDialog(), metadata, PokerRoomPage(), BuyInDialog(), Center(), Info(), Modal, MyControls() (+13 more)

### Community 2 - "web/package.json"
Cohesion: 0.16
Nodes (16): devDependencies, tailwindcss@^4.3.5, @tailwindcss/postcss@^4.3.5, @types/node@^24, @types/react@^19, @types/react-dom@^19, typescript@5.9.3, @types/node (+8 more)

### Community 3 - "Architecture & Plan Docs"
Cohesion: 0.06
Nodes (38): Bet limits 1 – 100 000 Martinů, Closed login: Discord via Supabase Auth + admin approval (pending), Crash recovery: finish unfinished rounds deterministically or refund, DB tables (profiles, wallets, ledger, seed_chains, roulette_rounds, roulette_bets), Decisions of 29. 11. 2026, pnpm deploy:game (build on VPS, no GitHub Actions), drand public randomness beacon (League of Entropy), Drizzle ORM (planned, later dropped) (+30 more)

### Community 4 - "AppShell.tsx"
Cohesion: 0.16
Nodes (18): AppLayout(), PlinkoIcon(), AppShell(), Chat(), time(), ChatBubble(), loadSeen(), saveSeen() (+10 more)

### Community 5 - "Roulette UI"
Cohesion: 0.06
Nodes (47): HomePage(), metadata, Page(), mockBets(), NAMES, Preview(), setPhase(), user() (+39 more)

### Community 6 - "Blackjack Table UI"
Cohesion: 0.15
Nodes (31): BlackjackTablePage(), metadata, ActionButton(), BjTable(), CHIPS, Rules(), Status(), useCountdown() (+23 more)

### Community 7 - "Blackjack Table Shared Logic"
Cohesion: 0.13
Nodes (30): ACTIONS, BjtSettleBet, Play, Round, Seat, A, B, C (+22 more)

### Community 8 - "Compose Web App Example"
Cohesion: 0.06
Nodes (37): context, dockerfile, condition, healthcheck, image, restart, volumes, condition (+29 more)

### Community 9 - "Blackjack Table Server"
Cohesion: 0.15
Nodes (3): BjTable, BjtEvents, BjtStore

### Community 10 - "Roulette Server"
Cohesion: 0.16
Nodes (4): sleep(), changed(), Roulette, RouletteEvents

### Community 11 - "clsx"
Cohesion: 0.14
Nodes (24): metadata, ProfilePage(), Profile(), REASON, Stat(), Deposit(), pay(), FakeCard() (+16 more)

### Community 12 - "Poker Hand Engine"
Cohesion: 0.14
Nodes (31): canAct(), clockwise(), evaluatePoker(), hi(), live(), needsAction(), nextToAct(), pkAct() (+23 more)

### Community 13 - "Game Server Dependencies"
Cohesion: 0.08
Nodes (32): dependencies, jose@^6.2.18, @martinbet/shared@workspace:*, postgres@^4.1.1, socket.io@^4.8.4, zod@^4.6.7, devDependencies, esbuild@^0.27.0 (+24 more)

### Community 14 - "Python Helper Scripts"
Cohesion: 0.13
Nodes (14): clone_repo(), main(), run(), update_repo(), write_source_file(), add(), bell(), clack() (+6 more)

### Community 15 - "supabase-postgres-best-practices/SKILL.md"
Cohesion: 0.23
Nodes (11): Impact Level Guidelines, Keyset Cursor (Multi-Column Row Comparison), Use Cursor-Based Pagination Instead of OFFSET, 1. Query Performance (query), 3. Security & RLS (security), 4. Schema Design (schema), 5. Concurrency & Locking (lock), 6. Data Access Patterns (data) (+3 more)

### Community 16 - "Game Server Entry & Auth"
Cohesion: 0.07
Nodes (27): jwks, KEYS_UNAVAILABLE, loadMe(), verifyToken(), bjtStore, fetchDrand(), sleep(), env (+19 more)

### Community 17 - "Socket Event Types"
Cohesion: 0.12
Nodes (28): PokerStore, BjtAction, BjtState, BjtVerify, BjAction, BjResponse, BjState, BjVerify (+20 more)

### Community 18 - "Compose Skill Concepts"
Cohesion: 0.10
Nodes (16): Per-service healthcheck start_period tuning, Assets, Checks, compose.override.yaml for development-only settings, develop.watch (sync, rebuild, sync+restart), Do not use this skill when, docker-build-strategies skill, Docker Compose Patterns (+8 more)

### Community 19 - "supabase/CHANGELOG.md"
Cohesion: 0.21
Nodes (7): Skill Feedback, Steps, supabase/agent-skills GitHub Repository, Debugging, Exposing Tables to the Data API (GRANT to anon/authenticated), Pinned Versions and Lockfiles (Supply-Chain Security), Supabase Documentation

### Community 20 - "Poker Table Layout"
Cohesion: 0.18
Nodes (21): PlayingCard(), CHIP, Chip(), Chips(), chips(), seatSpot(), slotOf(), Spot (+13 more)

### Community 21 - "Vitest Hooks & Tags"
Cohesion: 0.09
Nodes (24): provide and inject, Around Hooks, aroundAll, Basic Hooks, Cleanup Return Pattern, Concurrent Test Hooks, Extended Test Hooks, Hook Execution Order (+16 more)

### Community 22 - "Blackjack Solo Server"
Cohesion: 0.14
Nodes (34): action(), advance(), afterPeek(), answer(), apply(), busy, deal(), draw() (+26 more)

### Community 23 - "Wallet Chat & Allowlist"
Cohesion: 0.14
Nodes (23): sql, adminUpdate(), adminUsers(), allowlist(), allowlistAdd(), allowlistRemove(), booked(), chains() (+15 more)

### Community 24 - "Crash Server Loop"
Cohesion: 0.10
Nodes (14): Bet, changed(), close(), Crash, CrashEvents, credit(), insertBet(), publicBet() (+6 more)

### Community 25 - "parseMartin"
Cohesion: 0.27
Nodes (12): ActionBar(), CreateRoomDialog(), submit(), Field(), act(), createRoom(), usePoker, parseMartin() (+4 more)

### Community 26 - "Postgres Connection Management"
Cohesion: 0.14
Nodes (15): Configure Idle Connection Timeouts, idle_in_transaction_session_timeout, idle_session_timeout, max_connections, pg_stat_activity, Set Appropriate Connection Limits, work_mem, PgBouncer (+7 more)

### Community 27 - "Vitest Skill Overview"
Cohesion: 0.11
Nodes (21): vitest doctor, fsModuleCache, Concurrent Tests, Failing Tests, Focus Tests, Opt Out of Concurrency, Skip Tests, Test Modifiers (+13 more)

### Community 29 - "Postgres Index Diagnostics"
Cohesion: 0.12
Nodes (14): EXPLAIN ANALYZE, Sequential Scan, Supabase Docs: EXPLAIN, Use EXPLAIN ANALYZE to Diagnose Slow Queries, work_mem, Enable pg_stat_statements for Query Analysis, pg_stat_statements, Supabase Docs: pg_stat_statements (+6 more)

### Community 30 - "Vitest Coverage"
Cohesion: 0.11
Nodes (18): CI Integration, Code Coverage, Configuration, Coverage with Sharding, Ignoring Code, Istanbul, Istanbul, Key Points (+10 more)

### Community 31 - "Admin Panel"
Cohesion: 0.13
Nodes (17): Admin(), Balance(), IconAction(), Patch, PRESETS, STATUS, StatusBadge(), UserRow() (+9 more)

### Community 32 - "next"
Cohesion: 0.09
Nodes (50): nextConfig, CrashPage(), metadata, Page(), NAMES, Preview(), sleep(), user() (+42 more)

### Community 33 - "shared/src/index.ts"
Cohesion: 0.14
Nodes (43): BjtVerify(), CardChip(), RESULT, BjVerify(), CardChip(), CrashVerify(), DiceVerify(), Check (+35 more)

### Community 34 - "Common Compose Mistakes"
Cohesion: 0.09
Nodes (22): 1. Missing health checks on database dependencies, 2. Using `latest` tag, 3. Hardcoded secrets in compose.yaml, 4. Bind mount for database data, 5. Legacy filename, 6. Development settings in the base Compose file, 7. No restart policy, Bad (+14 more)

### Community 35 - "Vitest CLI"
Cohesion: 0.10
Nodes (22): Command Line Interface, Commands, Common Options, Key Points, Package.json Scripts, Sharding for CI, `vitest`, `vitest bench` (+14 more)

### Community 36 - "Provably Fair Core"
Cohesion: 0.21
Nodes (12): DEPOSIT_LIMIT_PER_HOUR, DEPOSIT_PRESETS, drandRoundAt(), MULTIPLIER, SLOTS, STRIP_ORDER, TIMING, computeRoll() (+4 more)

### Community 37 - "game/src/mines.ts"
Cohesion: 0.12
Nodes (37): bust(), cashout(), End, end(), flush(), Game, games, load() (+29 more)

### Community 38 - "Plinko.tsx"
Cohesion: 0.07
Nodes (50): drop(), nextSeed(), nextSeeds, queues, settle(), sha(), state(), verify() (+42 more)

### Community 39 - "ref_vitest"
Cohesion: 0.11
Nodes (11): verify, ranks, on(), db, Handler, lost(), Rows, games (+3 more)

### Community 40 - "Blackjack.tsx"
Cohesion: 0.10
Nodes (33): BlackjackPage(), metadata, metadata, MinesPage(), ActionButton(), applyEvent(), Blackjack(), act() (+25 more)

### Community 41 - "Docker Compose Deploy"
Cohesion: 0.10
Nodes (20): context, dockerfile, ALLOWED_ORIGINS, PORT, build, env_file, environment, image (+12 more)

### Community 42 - "Compose Dev Override"
Cohesion: 0.10
Nodes (19): context, dockerfile, target, ports, ports, watch, LOG_LEVEL, NODE_ENV (+11 more)

### Community 43 - "Supabase Skill Changelog"
Cohesion: 0.10
Nodes (20): [0.1.3](https://github.com/supabase/agent-skills/compare/v0.1.2...v0.1.3) (2026-06-02), [0.1.4](https://github.com/supabase/agent-skills/compare/v0.1.3...v0.1.4) (2026-06-05), [0.1.5](https://github.com/supabase/agent-skills/compare/v0.1.4...v0.1.5) (2026-07-10), [0.1.6](https://github.com/supabase/agent-skills/compare/v0.1.5...supabase-v0.1.6) (2026-07-30), [0.1.7](https://github.com/supabase/agent-skills/compare/v0.1.6...supabase-v0.1.7) (2026-08-12), [0.1.8](https://github.com/supabase/agent-skills/compare/v0.1.7...supabase-v0.1.8) (2026-09-24), [0.1.9](https://github.com/supabase/agent-skills/compare/v0.1.8...supabase-v0.1.9) (2026-09-28), Bug Fixes (+12 more)

### Community 44 - "Postgres Index Types & Vacuum"
Cohesion: 0.11
Nodes (16): ANALYZE, Autovacuum Tuning, Maintain Table Statistics with VACUUM and ANALYZE, Query Planner, Supabase Docs: VACUUM, VACUUM, B-tree Index, BRIN Index (+8 more)

### Community 45 - "Vitest Environments"
Cohesion: 0.11
Nodes (19): Available Environments, Browser Mode, Browser Mode (Separate from Environments), Configuration, CSS and Assets, Custom Environment, Environment with VM, Fixing External Dependencies (+11 more)

### Community 46 - "Test API"
Cohesion: 0.20
Nodes (10): Async Tests, Basic Test, Benchmarks (v5), Custom Test with Fixtures, Key Points, Retry Configuration, Tags, Test API (+2 more)

### Community 47 - "game/poker.ts"
Cohesion: 0.17
Nodes (21): RoomChat(), send(), time(), cardCount(), joinPokerLobby(), joinPokerRoom(), listen(), meId() (+13 more)

### Community 48 - "Postgres Locking & Transactions"
Cohesion: 0.11
Nodes (12): Deadlock, Deadlock Logging, PostgreSQL Docs: Deadlocks, Prevent Deadlocks with Consistent Lock Ordering, Keep Transactions Short to Reduce Lock Contention, Lock Contention, PostgreSQL Docs: Transaction Management, statement_timeout (+4 more)

### Community 49 - "Tailwind 4 Concepts"
Cohesion: 0.14
Nodes (10): @custom-variant for repeated selector patterns, @theme design tokens, @utility custom utilities, @import "tailwindcss" replaces @tailwind directives, Plain-text class scanning and @source, @reference for CSS modules and component styles, Changed v4 class syntax (trailing !, bg-(--var), scale-none, variant order), Split tooling packages (@tailwindcss/postcss, cli, vite) (+2 more)

### Community 50 - "Tailwind Engineering Playbook"
Cohesion: 0.11
Nodes (19): `@apply`, Arbitrary values, Component classes, Core mindset, Custom utilities, Custom variants, Default workflow, File organization (+11 more)

### Community 51 - "Lobby.tsx"
Cohesion: 0.17
Nodes (15): metadata, PokerLobbyPage(), CurrencyBadge(), Lobby(), MiniTable(), RoomCard(), Stat(), CzkCoin() (+7 more)

### Community 52 - "Vitest Type Testing"
Cohesion: 0.12
Nodes (18): assertType, Branded Types, Configuration, Equality vs Matching, expectTypeOf, expectTypeOf API, Function Types, Generic Types (+10 more)

### Community 53 - "UserError"
Cohesion: 0.23
Nodes (11): errorText(), handle(), lastSent, recentChat(), Row, sendChat(), toMessage(), UserError (+3 more)

### Community 54 - "Web TS Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 55 - "Blackjack Table Design Docs"
Cohesion: 0.19
Nodes (12): 10 s per decision, auto Stand on timeout, Socket events bjt:* and full-view broadcast to room bjt, Blackjack rules (infinite deck, 3:2, dealer stands on 17, one split), Dealer peek ends the round on dealer blackjack, apps/game/src/bjtable.ts (seats, round FSM, timers, money, recovery), Insurance (dealer ace, 10 s, half bet, pays 2:1), Blackjack round state machine (idle→betting→locked→dealing→insurance→playing→dealer→settled), Seat leaving, 20 s disconnect release, kick after 3 rounds without bet (+4 more)

### Community 56 - "Compose Skill Evals"
Cohesion: 0.11
Nodes (17): Eval: docker-compose-patterns, Expected behaviors, Expected behaviors, Expected behaviors, Expected behaviors, Must not, Must not, Must not (+9 more)

### Community 57 - "Supabase Migrations & MCP"
Cohesion: 0.24
Nodes (13): apply_migration (MCP), Core Principles, Database Advisors (supabase db advisors / get_advisors), execute_sql (MCP) / supabase db query, Making and Committing Schema Changes, Option A: Declarative schemas, Option B: Imperative migrations, Reference Guides (+5 more)

### Community 58 - "Vitest Vi Utilities"
Cohesion: 0.11
Nodes (18): Assertion Helpers — vi.defineHelper (4.1+), Conditional Mocking — vi.when (v5), Dynamic Mocking, Fake Timers, Global/Env Mocking, Global Mock Management, Hoisted Code, Key Points (+10 more)

### Community 59 - "Vitest Reporters & Sharding"
Cohesion: 0.13
Nodes (17): --merge-reports, .vitest artifact directory, CI Example (GitHub Actions), Merge Reports, Sharding, Blob & Merge (CI/sharding), Blob Reporter, Built-in Reporters (+9 more)

### Community 61 - "roulette.ts"
Cohesion: 0.22
Nodes (13): outcome(), RolledRow, Round, GameStore, Color, BetView, FairRound, FinishedRound (+5 more)

### Community 62 - "Postgres Reference Guidelines"
Cohesion: 0.13
Nodes (15): 1. Concrete Transformation Patterns, 2. Error-First Structure, 3. Quantified Impact, 4. Self-Contained Examples, 5. Semantic Naming, Key Principles, Reference Standards, Review Checklist (+7 more)

### Community 63 - "Vitest Mocking Concepts"
Cohesion: 0.19
Nodes (16): vi helper, vi.mocked, vi.mockObject, vi.waitFor, clearMocks, expect.poll, onCleanup, Auto-Cleanup with `using` (+8 more)

### Community 64 - "Vitest Describe API"
Cohesion: 0.12
Nodes (18): Basic Usage, Concurrent Suites, describe, Describe API, describe.each, describe.for, Focus Suites, Hooks in Suites (+10 more)

### Community 65 - "Vitest Test Filtering"
Cohesion: 0.12
Nodes (17): By File Path, By Test Name, Changed Files, CLI Filtering, Combining Filters, Environment-based Filtering, Focus Tests (.only), Include/Exclude Patterns (+9 more)

### Community 66 - "Vitest Timers & Dates"
Cohesion: 0.12
Nodes (17): Async Timer Methods, Auto-advancing and Tick Modes, Clearing Mocks, Conditional Mocking with vi.when (v5), Config Auto-Reset, Dynamic Mocking (vi.doMock), Hoisted Variables for Mocks, Key Points (+9 more)

### Community 67 - "Poker Lobby & Preview"
Cohesion: 0.38
Nodes (10): Page(), c(), config(), NAMES, Preview(), room(), seat(), table() (+2 more)

### Community 68 - "POKER.md"
Cohesion: 0.23
Nodes (11): Admin-created poker rooms (currency, blinds, buy-in range, 2–9 seats, timer), Kč balance (profiles.balance_czk, granted only by admin), Poker deploy steps (psql migration, deploy:game, push web), Poker lobby page /poker with live room boxes, Silver Kč coin and amounts next to gold Martiny, poker_hands_open_idx, poker_hands_table_idx, poker_seats_user_idx (+3 more)

### Community 69 - "Postgres Skill Changelog"
Cohesion: 0.12
Nodes (16): [1.2.0](https://github.com/supabase/agent-skills/compare/v1.1.1...v1.2.0) (2026-06-02), [1.3.0](https://github.com/supabase/agent-skills/compare/v1.2.0...v1.3.0) (2026-06-05), [1.4.0](https://github.com/supabase/agent-skills/compare/v1.3.0...v1.4.0) (2026-07-10), [1.5.0](https://github.com/supabase/agent-skills/compare/supabase-postgres-best-practices-v1.4.0...supabase-postgres-best-practices-v1.5.0) (2026-07-30), [1.6.0](https://github.com/supabase/agent-skills/compare/supabase-postgres-best-practices-v1.5.0...supabase-postgres-best-practices-v1.6.0) (2026-07-30), Bug Fixes, Bug Fixes, Bug Fixes (+8 more)

### Community 70 - "Row Level Security"
Cohesion: 0.21
Nodes (8): Apply Principle of Least Privilege, Supabase Blog: Roles and Privileges, auth.uid(), FORCE ROW LEVEL SECURITY, Row Level Security, Optimize RLS Policies for Performance, SECURITY DEFINER Function, Supabase Docs: RLS Performance

### Community 71 - "Vitest Snapshots"
Cohesion: 0.12
Nodes (16): Basic Snapshot, Concurrent Test Snapshots, Custom Serializers, Custom Snapshot Matchers (4.1+), Error Snapshots, File Snapshots, Inline Snapshots, Key Points (+8 more)

### Community 72 - "Seed Chains & DB"
Cohesion: 0.16
Nodes (16): credit(), json(), ref(), verify(), ChainGame, ChainSeed, createChain(), seedAt() (+8 more)

### Community 73 - "Core DB Schema"
Cohesion: 0.26
Nodes (13): ledger_deposit_idx, ledger_user_idx, on_auth_user_created, on_auth_user_updated, public.handle_new_user(), public.handle_user_updated(), public.ledger, public.profiles (+5 more)

### Community 74 - "Shared Package Manifest"
Cohesion: 0.15
Nodes (15): devDependencies, @types/node@^24, typescript@5.9.3, vitest@^5.1.2, exports, @types/node, typescript, vitest (+7 more)

### Community 75 - "Compose Volumes & Networks"
Cohesion: 0.13
Nodes (15): Anonymous volumes, Bind mounts, Custom networks for isolation, Default network, Excluding node_modules from bind mounts, External networks, Named volumes, Network aliases (+7 more)

### Community 76 - "Vitest Expect API"
Cohesion: 0.11
Nodes (19): Assertion Count, Asymmetric Matchers, Basic Assertions, Chai-Style Spy Assertions (4.1+), Conditional Mock Exhaustion (v5), Error Assertions, Expect API, expect.schemaMatching (+11 more)

### Community 77 - "dependencies"
Cohesion: 0.13
Nodes (15): dependencies, clsx@^2.1.1, lucide-react@^1.84.0, @martinbet/shared@workspace:*, next@16.4.6, react@19.3.1, react-dom@19.3.1, socket.io-client@^4.8.4 (+7 more)

### Community 78 - "Blackjack Table Preview"
Cohesion: 0.35
Nodes (11): Page(), base(), c(), frozen(), hand(), loop(), NAMES, Preview() (+3 more)

### Community 79 - "Motion Advisor Skill"
Cohesion: 0.16
Nodes (7): Emil Kowalski's design engineering philosophy, Commit stamp and stop-on-drift boundary, Notes for the plan author, Plan Template, Audit effort levels quick / standard / deep, execute <plan> through an executor in an isolated worktree, review-animations skill

### Community 80 - "Vitest Projects"
Cohesion: 0.14
Nodes (14): Basic Projects Setup, Browser + Node Projects, Different Environments, Global Setup per Project, Key Points, Monorepo Pattern, Per-Project Pool & Isolation (v4), Project-Specific Dependencies (+6 more)

### Community 81 - "Poker Hand Lifecycle"
Cohesion: 0.14
Nodes (4): PokerEvents, PokerStore, pkEndRound(), PokerConfig

### Community 82 - "Base TS Config"
Cohesion: 0.14
Nodes (13): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, noUncheckedIndexedAccess (+5 more)

### Community 83 - "Primary Keys & Data Types"
Cohesion: 0.17
Nodes (11): bigint IDs, Choose Appropriate Data Types, numeric for Money, PostgreSQL Docs: Data Types, text over varchar, timestamptz, Identity Column, PostgreSQL Docs: Identity Columns (+3 more)

### Community 84 - "Poker Server Types"
Cohesion: 0.26
Nodes (9): ACTIONS, Hand, Seat, PkAction, PkHand, PokerEval, PokerMove, PokerPhase (+1 more)

### Community 85 - "Compose Core Guidance"
Cohesion: 0.17
Nodes (12): Compose Watch, Core guidance, Dependency modeling, Destructive commands, Development overrides, Environment variables, File naming, Health checks (+4 more)

### Community 86 - "Blackjack Table Test Store"
Cohesion: 0.21
Nodes (3): deckOf(), FakeStore, setup()

### Community 87 - "game/src/poker.test.ts"
Cohesion: 0.12
Nodes (7): PokerHandPlayer, [A, B, C], CONFIG, U, POKER_TIMING, pokerDeck(), pokerMessage()

### Community 88 - "Supabase Security Checklist"
Cohesion: 0.21
Nodes (12): Fix suggestion, Source, What happened, app_metadata Instead of user_metadata for Authorization, auth.role() Deprecation (Use TO Clause), Ownership Predicate Against BOLA / IDOR, Supabase Security Checklist, Never Expose service_role / Secret Key in Public Clients (+4 more)

### Community 89 - "Poker DB Layer"
Cohesion: 0.15
Nodes (14): toId(), closeTable(), col(), createTable(), json(), loadTables(), pokerStore, SeatRow (+6 more)

### Community 90 - "Card"
Cohesion: 0.21
Nodes (12): Game, Table, BjGame, BjHand, BjPhase, Card, RANK_LABEL, Suit (+4 more)

### Community 91 - "Poker Plan (Czech)"
Cohesion: 0.17
Nodes (12): 1. Druhá měna „Kč“, 2. Poker – pravidla, 3. Místnosti, 4. Stránky, 5. Férovost (provably fair), 6. Peníze, 7. Architektura, 8. Testy (+4 more)

### Community 92 - "Compose Startup Order"
Cohesion: 0.18
Nodes (11): depends_on conditions, Elasticsearch, Health check patterns for common services, Init containers pattern, MongoDB, MySQL / MariaDB, PostgreSQL, RabbitMQ (+3 more)

### Community 94 - "Improve Animations Workflow"
Cohesion: 0.18
Nodes (11): Hard Rules, Improving Animations, Initial Response, Invocation Variants, Operating Posture, Phase 1 — Recon (always first), Phase 2 — Audit (parallel), Phase 3 — Vet, prioritize, confirm (+3 more)

### Community 95 - "Vitest Configuration"
Cohesion: 0.10
Nodes (19): Nested Projects, Test Projects, Basic Setup, Common Options, Conditional Configuration, Configuration, defineConfig, experimental.recordDependencies (+11 more)

### Community 96 - "roulette.test.ts"
Cohesion: 0.17
Nodes (5): A, B, BACK, PAID, Row

### Community 97 - "Monorepo Scripts"
Cohesion: 0.18
Nodes (10): name, packageManager, private, scripts, build, deploy:game, dev:game, dev:web (+2 more)

### Community 98 - "Compose Verification Runbook"
Cohesion: 0.20
Nodes (10): 1. Syntax and schema validation, 2. Health check presence, 3. Dependency ordering, 4. Volume definitions, 5. Environment variables and secrets, 6. Published ports and host mounts, 7. Image tags, 8. Runtime verification (+2 more)

### Community 99 - "Compose Skill Manifest"
Cohesion: 0.20
Nodes (9): delegates_to, description, do_not_use_when, id, owns, schema, title, use_when (+1 more)

### Community 100 - "Bundle Optimizer Concepts"
Cohesion: 0.24
Nodes (4): next/analyze/graph-v1.schema.json, next analyze snapshot export as JSONL, next-cache-components-optimizer skill, next-partial-prefetching-optimizer skill

### Community 101 - "Bundle Optimizer Workflow"
Cohesion: 0.20
Nodes (10): 1. Set the scope, 2. Capture and export a baseline, 3. Interpret the evidence, 4. Explain a candidate, 5. Verify one change — fix mode only, 6. Report and stop, Bundle optimizer, Community → min-cut pass (+2 more)

### Community 102 - "Next Dev Loop Steps"
Cohesion: 0.20
Nodes (10): after the edit — verify, before the edit — narrow the scope, gotchas, loop, next-dev-loop, preflight, reference, Report Next.js friction (+2 more)

### Community 103 - "Vitest Fixtures"
Cohesion: 0.20
Nodes (10): Built-in Context, Composing & Hooks, Custom Fixtures — Builder Pattern (4.1+, recommended), Fixture Options, Fixture Scopes (3.2+), Injected Fixtures (per-project values), Key Points, Object Syntax (Playwright-compatible) (+2 more)

### Community 104 - "Animation Audit Playbook"
Cohesion: 0.22
Nodes (9): 1. Purpose & frequency, 2. Easing & duration, 3. Physicality & origin, 4. Interruptibility, 5. Performance, 6. Accessibility, 7. Cohesion & tokens, 8. Missed opportunities (+1 more)

### Community 105 - "Client Dependency Analysis"
Cohesion: 0.25
Nodes (6): Client dependencies, Discover emitted modules, Reference-only Server Action stub, Trace findings, Validate candidates, Client-dependency scan table (possible leak / suppressed / unverified)

### Community 106 - "Next Dev Loop Concepts"
Cohesion: 0.33
Nodes (3): agent-browser CLI, get_compilation_issues, /_next/mcp endpoint

### Community 107 - "Tailwind 4 Docs Skill"
Cohesion: 0.22
Nodes (9): Common entry points, Initialization (required once per install), MDX handling, Migration checklist, Overview, Quick start, References map, Tailwind 4 Docs (+1 more)

### Community 108 - "Vitest Expect Extensions"
Cohesion: 0.25
Nodes (9): vi.defineHelper, Chai, expect, expect.assert, expect.extend, expect.soft, `expect.unreachable`, Type-Narrowing Assertions (4.0+) (+1 more)

### Community 109 - "Socket & Discord Login"
Cohesion: 0.39
Nodes (6): DiscordButton(), login(), LoginPage(), metadata, createClient(), keepLogin()

### Community 110 - "Poker Rules & Refunds"
Cohesion: 0.20
Nodes (10): /dev-preview/blackjack-stul (no-login UI preview), Blackjack money model (single-SQL bets, one-transaction payout, ledger ref bjstul:<round>), Blackjack table tests (vitest shared + full table simulation with fake DB and drand), Ledger currency column with buyin / cashout reasons, Minimum raise; short all-in does not reopen betting, Poker money model (stack = state at hand start, hand end in one transaction), No-Limit Texas Hold'em cash game without ante or rake, Side pots, uncalled bet return and odd-cent split (+2 more)

### Community 111 - "Vitest Benchmarking"
Cohesion: 0.25
Nodes (8): Benchmarking (v5), Comparing Implementations, Custom Provider (experimental), Defining & Running, Key Points, Stability Notes, Storing & Replaying Baselines, v5 Migration

### Community 112 - "Blackjack seed chain (seed_chains.game = 'blackjack') + drand"
Cohesion: 0.21
Nodes (8): Round opened by first bet + 10 s betting window, Card derivation: floor(f(n)×52) from HMAC_SHA256(serverSeed, drand-round:i), Migration 20261201010000_blackjack_table.sql (blackjack_rounds, blackjack_bets), Buy-in dialog (slider between min and max buy-in), Poker hand fairness check (/ferovost?poker=ID), Poker hand state machine (waiting→blinds→shuffling→preflop→flop→turn→river→showdown), Per-room poker chat, Full-screen poker room page /poker/[id]

### Community 114 - "Compose Skill Interface"
Cohesion: 0.29
Nodes (6): interface, default_prompt, display_name, short_description, policy, allow_implicit_invocation

### Community 116 - "Bundle Graph Methods"
Cohesion: 0.33
Nodes (3): Clustering — find logical communities, Conditional min cut — detach a target, Graph methods

### Community 117 - "Advisory Locks & Queues"
Cohesion: 0.29
Nodes (5): pg_advisory_xact_lock (Transaction-Level), pg_try_advisory_lock (Non-Blocking), Use Advisory Locks for Application-Level Locking, PostgreSQL Docs: SELECT FOR UPDATE SKIP LOCKED, Use SKIP LOCKED for Non-Blocking Queue Processing

### Community 118 - "Vitest Test Tags"
Cohesion: 0.29
Nodes (7): Applying Tags, Checking the Filter at Runtime, Defining Tags, Filtering by Tag, Key Points, Option conflict resolution, Test Tags (4.1+)

### Community 119 - "Game TS Config"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, types, extends, include, ../../tsconfig.base.json

### Community 120 - "Shared TS Config"
Cohesion: 0.29
Nodes (6): compilerOptions, lib, types, extends, include, ../../tsconfig.base.json

### Community 121 - "Allowlist & Chat Schema"
Cohesion: 0.31
Nodes (7): chat_messages_created_idx, chat_messages_user_idx, public.chat_messages, public.discord_allowlist, public.handle_new_user(), chat_messages_room_idx, public.handle_new_user()

### Community 122 - "game/src/crash.test.ts"
Cohesion: 0.24
Nodes (5): A, B, fly(), rest(), wait()

### Community 123 - "Postgres Identifier Naming"
Cohesion: 0.33
Nodes (4): Identifier Case Folding, PostgreSQL Docs: Identifiers and Key Words, snake_case Identifiers, Use Lowercase Identifiers for Compatibility

### Community 124 - "vitest/SKILL.md"
Cohesion: 0.11
Nodes (17): Generation Info, Parameterized Tests, test, test.each, test.for, Test Retry, bench fixture, BenchmarkProvider (+9 more)

### Community 125 - "Root Layout"
Cohesion: 0.33
Nodes (3): metadata, montserrat, viewport

### Community 126 - "Graphify Project Rules"
Cohesion: 0.40
Nodes (3): graphify, graphify update . after code changes, graphify-out project knowledge graph

### Community 127 - "Bundle Fix Patterns"
Cohesion: 0.40
Nodes (5): Duplicate browser dependency, Fix patterns, Lazy interaction feature, Other attributed assets, Server-rendered display work

### Community 128 - "Composite Indexes"
Cohesion: 0.40
Nodes (3): Composite Index, Create Composite Indexes for Multi-Column Queries, PostgreSQL Docs: Multicolumn Indexes

### Community 129 - "saysNothing"
Cohesion: 0.29
Nodes (7): @supabase/supabase-js@^2.119.2, saysNothing(), PUBLIC_PATHS, updateSession(), config, proxy(), @supabase/supabase-js

### Community 130 - "Vitest Module Mocking"
Cohesion: 0.40
Nodes (5): Auto-mock with Spy, Manual Mocks (__mocks__), Module Mocking, Partial Mock, Typed Mocks with `import()`

### Community 131 - "pnpm Workspace"
Cohesion: 0.40
Nodes (4): allowBuilds, esbuild, minimumReleaseAgeExclude, packages

### Community 132 - "Crash DB Schema"
Cohesion: 0.36
Nodes (6): public.seed_chains, crash_bets_user_idx, crash_rounds_finished_idx, public.crash_bets, public.crash_rounds, seed_chains_table_idx

### Community 133 - "Blackjack Table DB Schema"
Cohesion: 0.48
Nodes (6): Blackjack stůl (multiplayer blackjack table), Blackjack table deploy steps (psql migration, deploy:game, push web), blackjack_bets_user_idx, blackjack_rounds_open_idx, public.blackjack_bets, public.blackjack_rounds

### Community 136 - "Mines DB Schema"
Cohesion: 0.83
Nodes (3): mines_games_one_active, mines_games_user_idx, public.mines_games

### Community 137 - "Blackjack DB Schema"
Cohesion: 0.83
Nodes (3): blackjack_games_one_active, blackjack_games_user_idx, public.blackjack_games

### Community 143 - "server.ts"
Cohesion: 0.36
Nodes (6): GET(), POST(), RoomLayout(), createClient(), getProfile(), Profile

### Community 144 - "Index JSONB Columns for Efficient Querying"
Cohesion: 0.25
Nodes (6): Generated tsvector Column, Use tsvector for Full-Text Search, Expression Index on a JSONB Key, GIN Index, Index JSONB Columns for Efficient Querying, jsonb_path_ops Operator Class

### Community 145 - "Logo"
Cohesion: 0.39
Nodes (5): dynamic, metadata, WaitingPage(), ErrorPage(), Logo()

### Community 146 - "Use Covering Indexes to Avoid Table Lookups"
Cohesion: 0.33
Nodes (5): Covering Index, Index-Only Scan, PostgreSQL Docs: Index-Only Scans, Use Covering Indexes to Avoid Table Lookups, Index Scan

### Community 147 - "RLS in Exposed Schemas"
Cohesion: 0.40
Nodes (5): Enable Row Level Security for Multi-Tenant Data, Supabase Docs: Row Level Security, RLS in Exposed Schemas, SECURITY DEFINER Functions, security_invoker Views (Views Bypass RLS by Default)

### Community 148 - "features-coverage.md"
Cohesion: 0.40
Nodes (5): Coverage Ignore Hints, coverage.include, Coverage Thresholds, Istanbul Coverage Provider, V8 Coverage Provider

### Community 149 - ".view"
Cohesion: 0.40
Nodes (4): setup(), act(), until(), pkCollected()

### Community 150 - "Add Constraints Safely in Migrations"
Cohesion: 0.40
Nodes (3): Add Constraints Safely in Migrations, pg_constraint, PostgreSQL Docs: Constraints

### Community 151 - "Supabase Postgres Best Practices"
Cohesion: 0.40
Nodes (5): How to Use, References, Rule Categories by Priority, Supabase Postgres Best Practices, When to Apply

### Community 153 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, start, typecheck

### Community 154 - "Code Example Standards"
Cohesion: 0.50
Nodes (4): Code Example Standards, Comments, Language Tags, SQL Formatting

### Community 155 - "Use UPSERT for Insert-or-Update Operations"
Cohesion: 0.50
Nodes (3): Check-Then-Insert Race Condition, INSERT ... ON CONFLICT, Use UPSERT for Insert-or-Update Operations

### Community 156 - "Gold Crown Brand Mark"
Cohesion: 0.67
Nodes (4): Crown Badge Icon (crown.svg), Gold Crown Brand Mark, MartinBet Wordmark Logo (logo.svg), App Favicon (app/icon.svg)

## Knowledge Gaps
- **80 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `Never Expose service_role / Secret Key in Public Clients`, `next-cache-components-optimizer skill`, `next-partial-prefetching-optimizer skill` (+75 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 925 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `public.profiles` connect `Core DB Schema` to `Crash DB Schema`, `Blackjack Table DB Schema`, `POKER.md`, `Mines DB Schema`, `Blackjack DB Schema`, `Plinko DB Schema`, `Dice DB Schema`, `Allowlist & Chat Schema`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `Never Expose service_role / Secret Key in Public Clients` to the rest of the system?**
  _80 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Dice Game` be split into smaller, more focused modules?**
  _Cohesion score 0.06790890269151138 - nodes in this community are weakly interconnected._
- **Why does `play()` connect `Blackjack Table UI` to `Dice Game`, `next`, `PokerRoom.tsx`, `shared/src/index.ts`, `AppShell.tsx`, `Roulette UI`, `Plinko.tsx`, `Blackjack.tsx`, `clsx`, `game/poker.ts`, `Lobby.tsx`, `parseMartin`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Should `Architecture & Plan Docs` be split into smaller, more focused modules?**
  _Cohesion score 0.05858585858585859 - nodes in this community are weakly interconnected._
- **Why does `Migration 20261201010000_blackjack_table.sql (blackjack_rounds, blackjack_bets)` connect `Blackjack seed chain (seed_chains.game = 'blackjack') + drand` to `Architecture & Plan Docs`, `Blackjack Table DB Schema`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **Should `Roulette UI` be split into smaller, more focused modules?**
  _Cohesion score 0.06327683615819209 - nodes in this community are weakly interconnected._