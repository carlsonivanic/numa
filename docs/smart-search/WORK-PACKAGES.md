# Smart Search - Work Packages

Spec: `docs/smart-search/SPEC.md`. Progress: `docs/smart-search/PROGRESS.md`.

## General rules (every WP)

- Branch `feat/smart-search` in `~/local/balaka`. Read `CLAUDE.md` first (migration rules, SpotBugs 0 issues, no fallback values, Indonesian UI).
- Do not edit migrations V001-V029. New schema only in `V030__global_search.sql`.
- Alpine CSP build: register components in `src/main/resources/static/js/alpine-components.js`. Inline `<script>` needs `th:attr="nonce=${cspNonce}"`.
- Tailwind classes: after template changes regenerate `src/main/resources/static/css/app.css` the way the build does (`frontend-maven-plugin` in `pom.xml`; e.g. `./mvnw -q generate-resources` or the npx tailwind command it runs) so new classes exist.
- Tests: never run the full suite (60-90 min). Run only your tests with `./run-tests.sh -Dtest=<Class>` (Testcontainers + Docker are available). Never run two maven runs at once.
- Do not touch `~/apps/balaka` (live) or the running containers `balaka-app`, `balaka-db-1`.
- Commit only your paths, message in Conventional Commits, ending with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Do not push.
- Don't over-engineer: no new dependencies, no generic search framework, no config options nobody asked for.
- Report: files changed, tests run with pass/fail counts, anything not done, any decision you made.

## WP-01 Backend search engine

Scope:
- `V030__global_search.sql`: `CREATE EXTENSION IF NOT EXISTS pg_trgm;` + GIN `gin_trgm_ops` indexes on the match columns of section 1 tables (only text columns that are not encrypted).
- Package `com.artivisi.accountingfinance.search` (or `service.search`, follow existing layout): `SearchQuery` (parse: normalize, tokens, codes, amount, month/year hints, synonym/typo expansion), `SearchSynonyms`, `SearchScorer`, `SearchPageRegistry` (every sidebar link of `layouts/main.html` + quick actions, with authority, group, keywords), one provider per entity type, `GlobalSearchService` (runs providers allowed by authorities, scores, groups, limits), `GlobalSearchController` `GET /search/palette`.
- Security: endpoint requires authentication; register the path in the security config the way `/clients/search` is; per-type authority filter inside the service from `Authentication`.
- Amount parsing and Indonesian number formats as in SPEC section 3.

Selesai bila:
- `GET /search/palette?q=` returns quick actions + nothing else; `q=gaji` returns Penggajian page; `q=1.1.03` returns that account first; `q=7.464.600` / `q=7,46jt` find a transaction with that amount; `q=pnjualan` (typo) finds Penjualan pages/templates/accounts; EMPLOYEE role gets no ACCOUNT/TRANSACTION results.

Tests:
- `SearchQueryTest`, `SearchScorerTest` (plain JUnit: amounts, codes, typos, synonyms, ranking order).
- `GlobalSearchServiceTest` integration (Testcontainers, existing integration test data V800/V900+ or own inserts) covering authority filter and the "Selesai bila" queries.
- Controller test for 401/redirect when anonymous, JSON shape when logged in.
- `./mvnw spotbugs:check` clean for the new package.

## WP-02 Command palette UI

Scope:
- Alpine component `commandPalette` in `alpine-components.js`: open/close, global keydown (Cmd/Ctrl+K, `/` outside inputs, Esc), debounce 120 ms, seq counter, flat active index across groups, Enter / Cmd+Enter, recents in localStorage `balaka-search-recent`, highlight matched tokens (escape HTML; build highlight with DOM text nodes or `x-text` segments, never `x-html` on user/data strings).
- Markup in `layouts/main.html` (one modal, included once) + trigger button in desktop top bar and mobile header. If the layout has no desktop top bar, put the trigger at the top of the sidebar under the logo.
- Icons per type (inline SVG, Heroicons outline like the rest of the sidebar).
- Regenerate `app.css`.

Selesai bila: Cmd+K opens on any page, typing shows grouped results within ~200 ms, arrows+Enter navigate, Esc closes and restores focus, recents show on next open, works at 390 px width.

Tests:
- Playwright functional test `CommandPaletteTest` (follow existing `functional/` tests): open with Ctrl+K, search a seeded page name with a typo, Enter navigates; recent item shows after reopen; Esc closes.
- Screenshots: desktop open with results, empty state with recents, mobile 390 px. Save under `docs/smart-search/screenshots/`.

## WP-03 Deploy (orchestrator)

- Full review, docker build from a plain clone (git worktree breaks the git-commit-id plugin), bootstrap migration run, `docker compose up -d app`, smoke on balaka.kkvj.my.id.
