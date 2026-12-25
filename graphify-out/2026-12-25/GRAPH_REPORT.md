# Graph Report - martinbet  (2026-12-25)

## Corpus Check
- 293 files · ~136,320 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 4, .example 2, .css 1)

## Summary
- 2513 nodes · 5870 edges · 143 communities (131 shown, 12 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 185 edges (avg confidence: 0.86)
- Token cost: 701,590 input · 0 output

## Community Hubs (Navigation)
- Dice Game
- Poker Room UI
- Web Dependencies
- Architecture & Plan Docs
- App Shell & Pages
- Roulette UI
- Blackjack Table UI
- Blackjack Table Shared Logic
- Compose Web App Example
- Blackjack Table Server
- Roulette Server
- Shared UI & Lobby
- Poker Hand Engine
- Game Server Dependencies
- Python Helper Scripts
- Postgres Skill Overview
- Game Server Entry & Auth
- Socket Event Types
- Compose Skill Concepts
- Supabase Skill & Security
- Poker Table Layout
- Vitest Hooks & Tags
- Blackjack Solo Server
- Wallet Chat & Allowlist
- Crash Server Loop
- Bets & Deposits UI
- Postgres Connection Management
- Vitest Skill Overview
- Poker Table Server
- Postgres Index Diagnostics
- Vitest Coverage
- Admin Panel
- Crash UI
- Fairness Page & Verifiers
- Common Compose Mistakes
- Vitest CLI
- Provably Fair Core
- Mines Server
- Plinko Server & Rules
- Crash Rules & Bets
- Blackjack Solo UI
- Docker Compose Deploy
- Compose Dev Override
- Supabase Skill Changelog
- Postgres Index Types & Vacuum
- Vitest Environments
- Vitest Test API
- Sound & Chat UI
- Postgres Locking & Transactions
- Tailwind 4 Concepts
- Tailwind Engineering Playbook
- Vitest Config & Projects
- Vitest Type Testing
- Mines UI
- Web TS Config
- Blackjack Table Design Docs
- Compose Skill Evals
- Supabase Migrations & MCP
- Vitest Vi Utilities
- Vitest Reporters & Sharding
- Poker Server Tests
- Plinko Board
- Postgres Reference Guidelines
- Vitest Mocking Concepts
- Vitest Describe API
- Vitest Test Filtering
- Vitest Timers & Dates
- Poker Lobby & Preview
- Poker Design Docs
- Postgres Skill Changelog
- Row Level Security
- Vitest Snapshots
- Seed Chains & DB
- Core DB Schema
- Shared Package Manifest
- Compose Volumes & Networks
- Vitest Expect API
- Blackjack Verification
- Blackjack Table Preview
- Motion Advisor Skill
- Vitest Projects
- Poker Hand Lifecycle
- Base TS Config
- Primary Keys & Data Types
- Poker Server Types
- Compose Core Guidance
- Blackjack Table Test Store
- Poker Deck & Drand
- Poker Rooms Manager
- Poker DB Layer
- Plinko Autoplay
- Poker Plan (Czech)
- Compose Startup Order
- Motion Rules
- Improve Animations Workflow
- Vitest Configuration
- Crash Graph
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
- Poker Server Events
- Crash Preview
- Compose Skill Interface
- Compose Verify Script
- Bundle Graph Methods
- Advisory Locks & Queues
- Vitest Test Tags
- Game TS Config
- Shared TS Config
- Allowlist & Chat Schema
- Poker DB Schema
- Postgres Identifier Naming
- Vitest Generation Info
- Root Layout
- Graphify Project Rules
- Bundle Fix Patterns
- Composite Indexes
- Vitest Asymmetric Matchers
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

## God Nodes (most connected - your core abstractions)
1. `play()` - 102 edges
2. `useGame` - 89 edges
3. `UserError` - 57 edges
4. `sql` - 56 edges
5. `react` - 55 edges
6. `next` - 54 edges
7. `clsx` - 51 edges
8. `lucide-react` - 43 edges
9. `martins()` - 43 edges
10. `Card` - 41 edges

## Surprising Connections (you probably didn't know these)
- `pokerDeck()` --implements--> `Fisher–Yates 52-card deck with HMAC rejection sampling`  [INFERRED]
  packages/shared/src/poker.ts → docs/POKER.md
- `Louvain/Leiden community detection on the import graph` --semantically_similar_to--> `graphify-out project knowledge graph`  [INFERRED] [semantically similar]
  .agents/skills/next-bundle-optimizer/references/graph-methods.md → CLAUDE.md
- `Query the graph before grep or source reads` --semantically_similar_to--> `Ask the running app, not the codebase`  [INFERRED] [semantically similar]
  CLAUDE.md → .agents/skills/next-dev-loop/SKILL.md
- `Dealing-order card replay against recomputed seeds` --references--> `bjtDealtCards()`  [EXTRACTED]
  docs/BLACKJACK-STUL.md → packages/shared/src/bjtable.ts
- `Dealing-order card replay against recomputed seeds` --references--> `bjDealtCards()`  [EXTRACTED]
  docs/BLACKJACK-STUL.md → packages/shared/src/blackjack.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Provably fair pipeline: CSPRNG server seed + hash chain + drand → HMAC outcome → verification** — docs_plan_server_seed_csprng, docs_plan_hash_chain, docs_plan_drand, docs_plan_roulette_outcome_formula, docs_plan_round_verification [EXTRACTED 1.00]
- **Gold crown brand identity assets** — apps_web_public_crown_crown_badge, apps_web_public_logo_martinbet_logo, apps_web_src_app_icon_app_favicon, apps_web_public_logo_gold_crown_brand_mark [EXTRACTED 1.00]
- **Provably fair flow of the table games (seed chain + drand + browser verification)** — docs_blackjack_stul_blackjack_seed_chain, docs_blackjack_stul_card_derivation, docs_blackjack_stul_fairness_verify, docs_poker_poker_seed_chain, docs_poker_fisher_yates_deck, docs_poker_fairness_verify [EXTRACTED 1.00]
- **Ordered steps of the Tailwind abstraction ladder** — agents_skills_tailwind_4_docs_references_engineering_playbook_utilities_in_markup, agents_skills_tailwind_4_docs_references_engineering_playbook_theme_tokens, agents_skills_tailwind_4_docs_references_engineering_playbook_utility_directive, agents_skills_tailwind_4_docs_references_engineering_playbook_small_component_classes, agents_skills_tailwind_4_docs_references_engineering_playbook_apply_as_adapter [EXTRACTED 1.00]
- **Bundle deferral pipeline (export, communities, min-cut, lazy boundary, verify)** — agents_skills_next_bundle_optimizer_skill_next_analyze_export, agents_skills_next_bundle_optimizer_references_graph_methods_community_detection, agents_skills_next_bundle_optimizer_references_graph_methods_directed_min_cut, agents_skills_next_bundle_optimizer_references_fix_patterns_lazy_boundary, agents_skills_next_bundle_optimizer_skill_keep_only_improvements [INFERRED 0.95]
- **Postgres Connection Management Under Load** — agents_skills_supabase_postgres_best_practices_references_conn_idle_timeout_configure_idle_connection_timeouts, agents_skills_supabase_postgres_best_practices_references_conn_limits_set_appropriate_connection_limits, agents_skills_supabase_postgres_best_practices_references_conn_pooling_use_connection_pooling_for_all_applications, agents_skills_supabase_postgres_best_practices_references_conn_prepared_statements_use_prepared_statements_correctly_with_pooling [INFERRED 0.95]
- **RLS Bypass and Silent Failure Traps** — agents_skills_supabase_skill_security_invoker_views, agents_skills_supabase_skill_update_requires_select_policy, agents_skills_supabase_skill_auth_role_deprecation, agents_skills_supabase_skill_ownership_predicate_bola_idor, agents_skills_supabase_skill_using_and_with_check_on_update, agents_skills_supabase_skill_security_definer_functions [EXTRACTED 1.00]
- **Imperative Schema Change Workflow** — agents_skills_supabase_skill_option_b_imperative_migrations, agents_skills_supabase_skill_execute_sql, agents_skills_supabase_skill_database_advisors, agents_skills_supabase_skill_security_checklist, agents_skills_supabase_skill_supabase_db_pull [EXTRACTED 1.00]
- **Postgres Index Design Strategies** — agents_skills_supabase_postgres_best_practices_references_query_missing_indexes_add_indexes_on_where_and_join_columns, agents_skills_supabase_postgres_best_practices_references_query_composite_indexes_composite_index, agents_skills_supabase_postgres_best_practices_references_query_covering_indexes_covering_index, agents_skills_supabase_postgres_best_practices_references_query_partial_indexes_partial_index, agents_skills_supabase_postgres_best_practices_references_query_index_types_choose_the_right_index_type_for_your_data, agents_skills_supabase_postgres_best_practices_references_schema_foreign_key_indexes_foreign_key_index [INFERRED 0.85]
- **Postgres Slow Query Diagnosis Workflow** — agents_skills_supabase_postgres_best_practices_references_monitor_pg_stat_statements_pg_stat_statements, agents_skills_supabase_postgres_best_practices_references_monitor_explain_analyze_explain_analyze, agents_skills_supabase_postgres_best_practices_references_monitor_vacuum_analyze_analyze, agents_skills_supabase_postgres_best_practices_references_query_missing_indexes_add_indexes_on_where_and_join_columns [INFERRED 0.75]
- **Postgres Row Lock Concurrency Patterns** — agents_skills_supabase_postgres_best_practices_references_lock_deadlock_prevention_explicit_row_locking_in_id_order, agents_skills_supabase_postgres_best_practices_references_lock_deadlock_prevention_single_statement_atomic_update, agents_skills_supabase_postgres_best_practices_references_lock_short_transactions_external_calls_outside_transaction, agents_skills_supabase_postgres_best_practices_references_lock_skip_locked_atomic_claim_and_update [INFERRED 0.85]
- **Sharded CI run and report merge flow** — agents_skills_vitest_references_features_concurrency_sharding, agents_skills_vitest_references_features_reporters_blob_reporter, agents_skills_vitest_references_core_config_vitest_artifact_directory, agents_skills_vitest_references_core_cli_merge_reports, agents_skills_vitest_references_features_reporters_junit_and_json_reporters [EXTRACTED 1.00]
- **Ways to select which tests run** — agents_skills_vitest_references_features_filtering_testnamepattern, agents_skills_vitest_references_features_filtering_changed, agents_skills_vitest_references_features_filtering_since_last_run, agents_skills_vitest_references_features_filtering_last_failed, agents_skills_vitest_references_core_cli_vitest_related, agents_skills_vitest_references_features_test_tags_tagsfilter, agents_skills_vitest_references_core_test_api_test_modifiers, agents_skills_vitest_references_advanced_projects_test_projects [EXTRACTED 1.00]
- **Automatic test cleanup patterns** — agents_skills_vitest_references_core_hooks_lifecycle_hooks, agents_skills_vitest_references_core_hooks_around_hooks, agents_skills_vitest_references_core_hooks_ontestfinished, agents_skills_vitest_references_features_context_oncleanup, agents_skills_vitest_references_features_mocking_auto_cleanup_with_using, agents_skills_vitest_references_core_config_clearmocks [INFERRED 0.85]

## Communities (143 total, 12 thin omitted)

### Community 0 - "Dice Game"
Cohesion: 0.07
Nodes (60): bet(), nextSeed(), nextSeeds, queues, settle(), sha(), state(), verify() (+52 more)

### Community 1 - "Poker Room UI"
Cohesion: 0.10
Nodes (52): metadata, PokerRoomPage(), ActionBar(), BuyInDialog(), Center(), Info(), Modal, MyControls() (+44 more)

### Community 2 - "Web Dependencies"
Cohesion: 0.05
Nodes (46): dependencies, clsx@^2.1.1, lucide-react@^1.84.0, @martinbet/shared@workspace:*, next@16.4.6, react@19.3.1, react-dom@19.3.1, socket.io-client@^4.8.4 (+38 more)

### Community 3 - "Architecture & Plan Docs"
Cohesion: 0.06
Nodes (40): Blackjack table deploy steps (psql migration, deploy:game, push web), Migration 20261201010000_blackjack_table.sql (blackjack_rounds, blackjack_bets), Bet limits 1 – 100 000 Martinů, Closed login: Discord via Supabase Auth + admin approval (pending), Crash recovery: finish unfinished rounds deterministically or refund, DB tables (profiles, wallets, ledger, seed_chains, roulette_rounds, roulette_bets), Decisions of 29. 11. 2026, pnpm deploy:game (build on VPS, no GitHub Actions) (+32 more)

### Community 4 - "App Shell & Pages"
Cohesion: 0.11
Nodes (29): nextConfig, AppLayout(), GET(), POST(), dynamic, metadata, WaitingPage(), LoginPage() (+21 more)

### Community 5 - "Roulette UI"
Cohesion: 0.10
Nodes (31): HomePage(), metadata, Page(), mockBets(), NAMES, Preview(), setPhase(), user() (+23 more)

### Community 6 - "Blackjack Table UI"
Cohesion: 0.11
Nodes (35): BlackjackTablePage(), metadata, ActionButton(), BjTable(), CHIPS, Rules(), Status(), useCountdown() (+27 more)

### Community 7 - "Blackjack Table Shared Logic"
Cohesion: 0.11
Nodes (31): ACTIONS, BjtSettleBet, Play, Round, Seat, A, B, C (+23 more)

### Community 8 - "Compose Web App Example"
Cohesion: 0.06
Nodes (37): context, dockerfile, condition, healthcheck, image, restart, volumes, condition (+29 more)

### Community 9 - "Blackjack Table Server"
Cohesion: 0.14
Nodes (5): BjTable, BjtEvents, BjtStore, sleep(), UserError

### Community 10 - "Roulette Server"
Cohesion: 0.12
Nodes (14): BetError, Roulette, RouletteEvents, Round, sleep(), Color, BetView, FairRound (+6 more)

### Community 11 - "Shared UI & Lobby"
Cohesion: 0.15
Nodes (26): metadata, ProfilePage(), Profile(), REASON, Stat(), Players(), LABEL, RiskPicker() (+18 more)

### Community 12 - "Poker Hand Engine"
Cohesion: 0.12
Nodes (35): Suit, canAct(), clockwise(), evaluatePoker(), hi(), live(), needsAction(), nextToAct() (+27 more)

### Community 13 - "Game Server Dependencies"
Cohesion: 0.08
Nodes (32): dependencies, jose@^6.2.18, @martinbet/shared@workspace:*, postgres@^4.1.1, socket.io@^4.8.4, zod@^4.6.7, devDependencies, esbuild@^0.27.0 (+24 more)

### Community 14 - "Python Helper Scripts"
Cohesion: 0.13
Nodes (14): clone_repo(), main(), run(), update_repo(), write_source_file(), add(), bell(), clack() (+6 more)

### Community 15 - "Postgres Skill Overview"
Cohesion: 0.08
Nodes (25): Generated tsvector Column, Use tsvector for Full-Text Search, Expression Index on a JSONB Key, GIN Index, Index JSONB Columns for Efficient Querying, jsonb_path_ops Operator Class, Impact Level Guidelines, Keyset Cursor (Multi-Column Row Comparison) (+17 more)

### Community 16 - "Game Server Entry & Auth"
Cohesion: 0.10
Nodes (23): jwks, loadMe(), verifyToken(), env, bjt, crash, errorText(), handle() (+15 more)

### Community 17 - "Socket Event Types"
Cohesion: 0.11
Nodes (29): Queued, BjtVerify, BjAction, BjResponse, BjState, CrashEnd, CrashState, CrashVerify (+21 more)

### Community 18 - "Compose Skill Concepts"
Cohesion: 0.10
Nodes (16): Per-service healthcheck start_period tuning, Assets, Checks, compose.override.yaml for development-only settings, develop.watch (sync, rebuild, sync+restart), Do not use this skill when, docker-build-strategies skill, Docker Compose Patterns (+8 more)

### Community 19 - "Supabase Skill & Security"
Cohesion: 0.11
Nodes (22): Fix suggestion, Source, What happened, Skill Feedback, Steps, supabase/agent-skills GitHub Repository, app_metadata Instead of user_metadata for Authorization, auth.role() Deprecation (Use TO Clause) (+14 more)

### Community 20 - "Poker Table Layout"
Cohesion: 0.15
Nodes (24): Face(), PlayingCard(), CHIP, Chip(), Chips(), chips(), seatSpot(), slotOf() (+16 more)

### Community 21 - "Vitest Hooks & Tags"
Cohesion: 0.09
Nodes (27): provide and inject, describe, Around Hooks, aroundAll, Basic Hooks, Cleanup Return Pattern, Concurrent Test Hooks, Extended Test Hooks (+19 more)

### Community 22 - "Blackjack Solo Server"
Cohesion: 0.16
Nodes (26): action(), advance(), afterPeek(), debit(), draw(), endOnBlackjack(), finishIfDone(), Game (+18 more)

### Community 23 - "Wallet Chat & Allowlist"
Cohesion: 0.12
Nodes (25): lastSent, recentChat(), Row, sendChat(), toMessage(), sql, adminUpdate(), adminUsers() (+17 more)

### Community 24 - "Crash Server Loop"
Cohesion: 0.14
Nodes (5): Crash, CrashEvents, settleAbandoned(), sleep(), CrashRoundView

### Community 25 - "Bets & Deposits UI"
Cohesion: 0.12
Nodes (23): Deposit(), pay(), FakeCard(), Step, DepositPage(), metadata, BetBoard(), bet() (+15 more)

### Community 26 - "Postgres Connection Management"
Cohesion: 0.10
Nodes (19): Configure Idle Connection Timeouts, idle_in_transaction_session_timeout, idle_session_timeout, max_connections, pg_stat_activity, Set Appropriate Connection Limits, work_mem, PgBouncer (+11 more)

### Community 27 - "Vitest Skill Overview"
Cohesion: 0.13
Nodes (16): Bail on Failure, Concurrency & Parallelism, Concurrent Tests, File Parallelism, Isolation, Key Points, Max Concurrency, Opting Out of Concurrency (+8 more)

### Community 29 - "Postgres Index Diagnostics"
Cohesion: 0.09
Nodes (19): EXPLAIN ANALYZE, Sequential Scan, Supabase Docs: EXPLAIN, Use EXPLAIN ANALYZE to Diagnose Slow Queries, work_mem, Enable pg_stat_statements for Query Analysis, pg_stat_statements, Supabase Docs: pg_stat_statements (+11 more)

### Community 30 - "Vitest Coverage"
Cohesion: 0.09
Nodes (23): CI Integration, Code Coverage, Configuration, Coverage Ignore Hints, coverage.include, Coverage Thresholds, Coverage with Sharding, Ignoring Code (+15 more)

### Community 31 - "Admin Panel"
Cohesion: 0.13
Nodes (17): Admin(), Balance(), BalanceDialog(), IconAction(), Patch, PRESETS, STATUS, StatusBadge() (+9 more)

### Community 32 - "Crash UI"
Cohesion: 0.22
Nodes (19): CrashPage(), metadata, AUTO_PRESETS, Crash(), load(), save(), useCrashSounds(), CrashHistory() (+11 more)

### Community 33 - "Fairness Page & Verifiers"
Cohesion: 0.26
Nodes (18): BjtVerify(), CrashVerify(), Check, COLOR_NAME, Fairness(), Field(), verify(), MinesVerify() (+10 more)

### Community 34 - "Common Compose Mistakes"
Cohesion: 0.09
Nodes (22): 1. Missing health checks on database dependencies, 2. Using `latest` tag, 3. Hardcoded secrets in compose.yaml, 4. Bind mount for database data, 5. Legacy filename, 6. Development settings in the base Compose file, 7. No restart policy, Bad (+14 more)

### Community 35 - "Vitest CLI"
Cohesion: 0.12
Nodes (20): Command Line Interface, Commands, Common Options, Key Points, Package.json Scripts, Sharding for CI, `vitest`, `vitest bench` (+12 more)

### Community 36 - "Provably Fair Core"
Cohesion: 0.16
Nodes (18): verify(), cardFromIndex(), cardSequence(), SUITS, value(), CENTS, DEPOSIT_LIMIT_PER_HOUR, DEPOSIT_PRESETS (+10 more)

### Community 37 - "Mines Server"
Cohesion: 0.19
Nodes (20): cashout(), Game, games, nextSeed(), nextSeeds, persist(), pgArray(), restore() (+12 more)

### Community 38 - "Plinko Server & Rules"
Cohesion: 0.16
Nodes (20): drop(), nextSeed(), nextSeeds, queues, settle(), sha(), state(), verify() (+12 more)

### Community 39 - "Crash Rules & Bets"
Cohesion: 0.17
Nodes (16): Bet, insertBet(), publicBet(), Round, CrashStore, CRASH_GROWTH, CRASH_MAX_X100, CRASH_MIN_AUTO_X100 (+8 more)

### Community 40 - "Blackjack Solo UI"
Cohesion: 0.17
Nodes (19): BlackjackPage(), metadata, ActionButton(), applyEvent(), Blackjack(), act(), animate(), deal() (+11 more)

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

### Community 46 - "Vitest Test API"
Cohesion: 0.10
Nodes (20): Async Tests, Basic Test, Benchmarks (v5), Concurrent Tests, Custom Test with Fixtures, Failing Tests, Focus Tests, Key Points (+12 more)

### Community 47 - "Sound & Chat UI"
Cohesion: 0.15
Nodes (17): Chat(), send(), time(), ChatBubble(), loadSeen(), saveSeen(), buffers, initSound() (+9 more)

### Community 48 - "Postgres Locking & Transactions"
Cohesion: 0.11
Nodes (12): Deadlock, Deadlock Logging, PostgreSQL Docs: Deadlocks, Prevent Deadlocks with Consistent Lock Ordering, Keep Transactions Short to Reduce Lock Contention, Lock Contention, PostgreSQL Docs: Transaction Management, statement_timeout (+4 more)

### Community 49 - "Tailwind 4 Concepts"
Cohesion: 0.14
Nodes (10): @custom-variant for repeated selector patterns, @theme design tokens, @utility custom utilities, @import "tailwindcss" replaces @tailwind directives, Plain-text class scanning and @source, @reference for CSS modules and component styles, Changed v4 class syntax (trailing !, bg-(--var), scale-none, variant order), Split tooling packages (@tailwindcss/postcss, cli, vite) (+2 more)

### Community 50 - "Tailwind Engineering Playbook"
Cohesion: 0.11
Nodes (19): `@apply`, Arbitrary values, Component classes, Core mindset, Custom utilities, Custom variants, Default workflow, File organization (+11 more)

### Community 51 - "Vitest Config & Projects"
Cohesion: 0.12
Nodes (17): Nested Projects, Test Projects, vitest doctor, defineConfig, experimental.recordDependencies, fsModuleCache, mergeConfig, Results Cache (+9 more)

### Community 52 - "Vitest Type Testing"
Cohesion: 0.12
Nodes (18): assertType, Branded Types, Configuration, Equality vs Matching, expectTypeOf, expectTypeOf API, Function Types, Generic Types (+10 more)

### Community 53 - "Mines UI"
Cohesion: 0.22
Nodes (13): metadata, MinesPage(), BombIcon(), GemIcon(), BOARD, load(), Mines(), cashout() (+5 more)

### Community 54 - "Web TS Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 55 - "Blackjack Table Design Docs"
Cohesion: 0.13
Nodes (15): 10 s per decision, auto Stand on timeout, Round opened by first bet + 10 s betting window, Socket events bjt:* and full-view broadcast to room bjt, Blackjack rules (infinite deck, 3:2, dealer stands on 17, one split), Card derivation: floor(f(n)×52) from HMAC_SHA256(serverSeed, drand-round:i), Dealer peek ends the round on dealer blackjack, Blackjack table fairness check (/ferovost?bjstul=ID), apps/game/src/bjtable.ts (seats, round FSM, timers, money, recovery) (+7 more)

### Community 56 - "Compose Skill Evals"
Cohesion: 0.11
Nodes (17): Eval: docker-compose-patterns, Expected behaviors, Expected behaviors, Expected behaviors, Expected behaviors, Must not, Must not, Must not (+9 more)

### Community 57 - "Supabase Migrations & MCP"
Cohesion: 0.16
Nodes (16): Add Constraints Safely in Migrations, pg_constraint, PostgreSQL Docs: Constraints, apply_migration (MCP), Core Principles, Database Advisors (supabase db advisors / get_advisors), execute_sql (MCP) / supabase db query, Making and Committing Schema Changes (+8 more)

### Community 58 - "Vitest Vi Utilities"
Cohesion: 0.11
Nodes (18): Assertion Helpers — vi.defineHelper (4.1+), Conditional Mocking — vi.when (v5), Dynamic Mocking, Fake Timers, Global/Env Mocking, Global Mock Management, Hoisted Code, Key Points (+10 more)

### Community 59 - "Vitest Reporters & Sharding"
Cohesion: 0.13
Nodes (17): --merge-reports, .vitest artifact directory, CI Example (GitHub Actions), Merge Reports, Sharding, Blob & Merge (CI/sharding), Blob Reporter, Built-in Reporters (+9 more)

### Community 60 - "Poker Server Tests"
Cohesion: 0.14
Nodes (8): [A, B, C], CONFIG, FakeStore, setup(), act(), until(), U, POKER_TIMING

### Community 61 - "Plinko Board"
Cohesion: 0.18
Nodes (14): Ball, Board, BoardHandle, Geometry, geometry(), hex(), mix(), ramp() (+6 more)

### Community 62 - "Postgres Reference Guidelines"
Cohesion: 0.14
Nodes (15): 1. Concrete Transformation Patterns, 2. Error-First Structure, 3. Quantified Impact, 4. Self-Contained Examples, 5. Semantic Naming, Code Example Standards, Comments, Key Principles (+7 more)

### Community 63 - "Vitest Mocking Concepts"
Cohesion: 0.21
Nodes (15): vi helper, vi.mocked, vi.mockObject, vi.waitFor, clearMocks, expect.poll, Auto-Cleanup with `using`, Fake Timers (+7 more)

### Community 64 - "Vitest Describe API"
Cohesion: 0.12
Nodes (17): Basic Usage, Concurrent Suites, Describe API, describe.each, describe.for, Focus Suites, Hooks in Suites, Key Points (+9 more)

### Community 65 - "Vitest Test Filtering"
Cohesion: 0.12
Nodes (17): By File Path, By Test Name, Changed Files, CLI Filtering, Combining Filters, Environment-based Filtering, Focus Tests (.only), Include/Exclude Patterns (+9 more)

### Community 66 - "Vitest Timers & Dates"
Cohesion: 0.12
Nodes (17): Async Timer Methods, Auto-advancing and Tick Modes, Clearing Mocks, Conditional Mocking with vi.when (v5), Config Auto-Reset, Dynamic Mocking (vi.doMock), Hoisted Variables for Mocks, Key Points (+9 more)

### Community 67 - "Poker Lobby & Preview"
Cohesion: 0.24
Nodes (14): metadata, PokerLobbyPage(), Page(), c(), config(), NAMES, Preview(), room() (+6 more)

### Community 68 - "Poker Design Docs"
Cohesion: 0.18
Nodes (13): Admin-created poker rooms (currency, blinds, buy-in range, 2–9 seats, timer), Buy-in dialog (slider between min and max buy-in), Kč balance (profiles.balance_czk, granted only by admin), Poker deploy steps (psql migration, deploy:game, push web), Poker hand fairness check (/ferovost?poker=ID), Poker hand state machine (waiting→blinds→shuffling→preflop→flop→turn→river→showdown), Ledger currency column with buyin / cashout reasons, Poker lobby page /poker with live room boxes (+5 more)

### Community 69 - "Postgres Skill Changelog"
Cohesion: 0.12
Nodes (16): [1.2.0](https://github.com/supabase/agent-skills/compare/v1.1.1...v1.2.0) (2026-06-02), [1.3.0](https://github.com/supabase/agent-skills/compare/v1.2.0...v1.3.0) (2026-06-05), [1.4.0](https://github.com/supabase/agent-skills/compare/v1.3.0...v1.4.0) (2026-07-10), [1.5.0](https://github.com/supabase/agent-skills/compare/supabase-postgres-best-practices-v1.4.0...supabase-postgres-best-practices-v1.5.0) (2026-07-30), [1.6.0](https://github.com/supabase/agent-skills/compare/supabase-postgres-best-practices-v1.5.0...supabase-postgres-best-practices-v1.6.0) (2026-07-30), Bug Fixes, Bug Fixes, Bug Fixes (+8 more)

### Community 70 - "Row Level Security"
Cohesion: 0.16
Nodes (10): Apply Principle of Least Privilege, Supabase Blog: Roles and Privileges, auth.uid(), Enable Row Level Security for Multi-Tenant Data, FORCE ROW LEVEL SECURITY, Row Level Security, Supabase Docs: Row Level Security, Optimize RLS Policies for Performance (+2 more)

### Community 71 - "Vitest Snapshots"
Cohesion: 0.12
Nodes (16): Basic Snapshot, Concurrent Test Snapshots, Custom Serializers, Custom Snapshot Matchers (4.1+), Error Snapshots, File Snapshots, Inline Snapshots, Key Points (+8 more)

### Community 72 - "Seed Chains & DB"
Cohesion: 0.22
Nodes (12): bjtStore, json(), verify(), ChainGame, ChainSeed, createChain(), seedAt(), seedFor() (+4 more)

### Community 73 - "Core DB Schema"
Cohesion: 0.24
Nodes (14): ledger_deposit_idx, ledger_user_idx, on_auth_user_created, on_auth_user_updated, public.handle_new_user(), public.handle_user_updated(), public.ledger, public.profiles (+6 more)

### Community 74 - "Shared Package Manifest"
Cohesion: 0.15
Nodes (15): devDependencies, @types/node@^24, typescript@5.9.3, vitest@^5.1.2, exports, @types/node, typescript, vitest (+7 more)

### Community 75 - "Compose Volumes & Networks"
Cohesion: 0.13
Nodes (15): Anonymous volumes, Bind mounts, Custom networks for isolation, Default network, Excluding node_modules from bind mounts, External networks, Named volumes, Network aliases (+7 more)

### Community 76 - "Vitest Expect API"
Cohesion: 0.13
Nodes (15): Assertion Count, Basic Assertions, Chai-Style Spy Assertions (4.1+), Conditional Mock Exhaustion (v5), Error Assertions, Expect API, Extending Matchers, Key Points (+7 more)

### Community 77 - "Blackjack Verification"
Cohesion: 0.27
Nodes (12): CardChip(), RESULT, BjVerify(), CardChip(), bjtCardSequence(), bjtMessage(), bjDealtCards(), BjVerify (+4 more)

### Community 78 - "Blackjack Table Preview"
Cohesion: 0.31
Nodes (13): Page(), base(), c(), frozen(), hand(), loop(), NAMES, Preview() (+5 more)

### Community 79 - "Motion Advisor Skill"
Cohesion: 0.16
Nodes (7): Emil Kowalski's design engineering philosophy, Commit stamp and stop-on-drift boundary, Notes for the plan author, Plan Template, Audit effort levels quick / standard / deep, execute <plan> through an executor in an isolated worktree, review-animations skill

### Community 80 - "Vitest Projects"
Cohesion: 0.14
Nodes (14): Basic Projects Setup, Browser + Node Projects, Different Environments, Global Setup per Project, Key Points, Monorepo Pattern, Per-Project Pool & Isolation (v4), Project-Specific Dependencies (+6 more)

### Community 81 - "Poker Hand Lifecycle"
Cohesion: 0.22
Nodes (3): PokerStore, sleep(), PokerConfig

### Community 82 - "Base TS Config"
Cohesion: 0.14
Nodes (13): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, noUncheckedIndexedAccess (+5 more)

### Community 83 - "Primary Keys & Data Types"
Cohesion: 0.17
Nodes (11): bigint IDs, Choose Appropriate Data Types, numeric for Money, PostgreSQL Docs: Data Types, text over varchar, timestamptz, Identity Column, PostgreSQL Docs: Identity Columns (+3 more)

### Community 84 - "Poker Server Types"
Cohesion: 0.22
Nodes (10): ACTIONS, Hand, PokerSeatRow, Seat, pkCollected(), PkHand, PokerEval, PokerMove (+2 more)

### Community 85 - "Compose Core Guidance"
Cohesion: 0.17
Nodes (12): Compose Watch, Core guidance, Dependency modeling, Destructive commands, Development overrides, Environment variables, File naming, Health checks (+4 more)

### Community 87 - "Poker Deck & Drand"
Cohesion: 0.30
Nodes (10): fetchDrand(), sleep(), CardChip(), PokerVerify(), same(), DRAND, drandRoundTime(), pokerDeal() (+2 more)

### Community 88 - "Poker Rooms Manager"
Cohesion: 0.18
Nodes (3): main(), cancelOpenHands(), PokerRooms

### Community 89 - "Poker DB Layer"
Cohesion: 0.21
Nodes (9): closeTable(), col(), createTable(), json(), loadTables(), pokerStore, TableRow, toConfig() (+1 more)

### Community 90 - "Plinko Autoplay"
Cohesion: 0.30
Nodes (11): metadata, PlinkoPage(), load(), Plinko(), dropBall(), landed(), onMain(), pump() (+3 more)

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
Cohesion: 0.18
Nodes (11): Basic Setup, Common Options, Conditional Configuration, Configuration, Key Points, Merging Configs, Projects (Monorepos), Using with Existing Vite Config (+3 more)

### Community 96 - "Crash Graph"
Cohesion: 0.35
Nodes (9): Countdown(), draw(), flight(), fmtX(), niceStep(), PAD, useServerNow(), crashMsFor() (+1 more)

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
Nodes (6): DiscordButton(), login(), GameSocket, getSocket(), syncTime(), createClient()

### Community 110 - "Poker Rules & Refunds"
Cohesion: 0.25
Nodes (7): /dev-preview/blackjack-stul (no-login UI preview), Blackjack money model (single-SQL bets, one-transaction payout, ledger ref bjstul:<round>), Blackjack table tests (vitest shared + full table simulation with fake DB and drand), Minimum raise; short all-in does not reopen betting, No-Limit Texas Hold'em cash game without ante or rake, Side pots, uncalled bet return and odd-cent split, Poker tests (hand ranks, side pots, thousands of random hands, table simulation)

### Community 111 - "Vitest Benchmarking"
Cohesion: 0.25
Nodes (8): Benchmarking (v5), Comparing Implementations, Custom Provider (experimental), Defining & Running, Key Points, Stability Notes, Storing & Replaying Baselines, v5 Migration

### Community 113 - "Crash Preview"
Cohesion: 0.43
Nodes (6): Page(), NAMES, Preview(), sleep(), user(), crashPayout()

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
Cohesion: 0.43
Nodes (6): chat_messages_created_idx, chat_messages_user_idx, public.chat_messages, public.discord_allowlist, public.handle_new_user(), chat_messages_room_idx

### Community 122 - "Poker DB Schema"
Cohesion: 0.52
Nodes (6): poker_hands_open_idx, poker_hands_table_idx, poker_seats_user_idx, public.poker_hands, public.poker_seats, public.poker_tables

### Community 123 - "Postgres Identifier Naming"
Cohesion: 0.33
Nodes (4): Identifier Case Folding, PostgreSQL Docs: Identifiers and Key Words, snake_case Identifiers, Use Lowercase Identifiers for Compatibility

### Community 124 - "Vitest Generation Info"
Cohesion: 0.33
Nodes (4): Generation Info, Jest-compatible API, Vite, Vitest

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

### Community 129 - "Vitest Asymmetric Matchers"
Cohesion: 0.50
Nodes (4): Asymmetric Matchers, expect.schemaMatching, toHaveBeenExhausted, vi.when

### Community 130 - "Vitest Module Mocking"
Cohesion: 0.40
Nodes (5): Auto-mock with Spy, Manual Mocks (__mocks__), Module Mocking, Partial Mock, Typed Mocks with `import()`

### Community 131 - "pnpm Workspace"
Cohesion: 0.40
Nodes (4): allowBuilds, esbuild, minimumReleaseAgeExclude, packages

### Community 132 - "Crash DB Schema"
Cohesion: 0.70
Nodes (4): crash_bets_user_idx, crash_rounds_finished_idx, public.crash_bets, public.crash_rounds

### Community 133 - "Blackjack Table DB Schema"
Cohesion: 0.70
Nodes (4): blackjack_bets_user_idx, blackjack_rounds_open_idx, public.blackjack_bets, public.blackjack_rounds

### Community 136 - "Mines DB Schema"
Cohesion: 0.83
Nodes (3): mines_games_one_active, mines_games_user_idx, public.mines_games

### Community 137 - "Blackjack DB Schema"
Cohesion: 0.83
Nodes (3): blackjack_games_one_active, blackjack_games_user_idx, public.blackjack_games

## Knowledge Gaps
- **80 isolated node(s):** `../../tsconfig.base.json`, `../../tsconfig.base.json`, `Drizzle ORM (planned, later dropped)`, `Roulette payouts & 6.67% house edge (red/black 2×, green 14×)`, `Synchronized spin animation derived from hash + server time sync` (+75 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 871 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `App Shell & Pages` to `Crash UI`, `Fairness Page & Verifiers`, `Web Dependencies`, `Dice Game`, `Poker Lobby & Preview`, `Roulette UI`, `Blackjack Table UI`, `Poker Room UI`, `Blackjack Solo UI`, `Shared UI & Lobby`, `Blackjack Table Preview`, `Crash Preview`, `Mines UI`, `Bets & Deposits UI`, `Plinko Autoplay`, `Root Layout`, `Admin Panel`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **What connects `../../tsconfig.base.json`, `../../tsconfig.base.json`, `Drizzle ORM (planned, later dropped)` to the rest of the system?**
  _80 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Dice Game` be split into smaller, more focused modules?**
  _Cohesion score 0.07082494969818913 - nodes in this community are weakly interconnected._
- **Why does `UserError` connect `Blackjack Table Server` to `Dice Game`, `Provably Fair Core`, `Mines Server`, `Plinko Server & Rules`, `Blackjack Table Shared Logic`, `Seed Chains & DB`, `Crash Rules & Bets`, `Poker Server Tests`, `Wallet Chat & Allowlist`, `Poker Server Types`, `Blackjack Solo Server`, `Blackjack Table Test Store`, `Crash Server Loop`, `Poker DB Layer`, `Poker Rooms Manager`, `Poker Table Server`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._
- **Should `Poker Room UI` be split into smaller, more focused modules?**
  _Cohesion score 0.09508196721311475 - nodes in this community are weakly interconnected._
- **Why does `public.profiles` connect `Core DB Schema` to `Crash DB Schema`, `Blackjack Table DB Schema`, `Mines DB Schema`, `Blackjack DB Schema`, `Plinko DB Schema`, `Dice DB Schema`, `Allowlist & Chat Schema`, `Poker DB Schema`?**
  _High betweenness centrality (0.017) - this node is a cross-community bridge._
- **Should `Web Dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.05357142857142857 - nodes in this community are weakly interconnected._