# Smart Search - Progress

| WP | Status | Notes |
|---|---|---|
| WP-01 Backend search engine | done | `GET /search/palette?q=` (package `com.artivisi.accountingfinance.search`: `SearchQuery`, `SearchSynonyms`, `SearchScorer`, `SearchPageRegistry`, `GlobalSearchService`, `GlobalSearchController`, `SearchResponse`). V030 = pg_trgm + 21 GIN trigram indexes. Providers are rows in one table in `GlobalSearchService`. Auth: path falls under `anyRequest().authenticated()` (anonymous gets 401), per-type VIEW authority checked in the service. Tests: SearchQueryTest, SearchScorerTest, GlobalSearchServiceTest, GlobalSearchControllerTest (29 pass). SpotBugs: no findings in the new package (needed `.search.` in the EI_EXPOSE exclusion). Deviations: see below. |
| WP-02 Command palette UI | done | Alpine `commandPalette` (alpine-components.js), one modal in `layouts/main.html`, search-field trigger + Ctrl K/⌘K hint in the desktop top bar, magnifier in the mobile header (top bar exists, so no sidebar trigger). Highlight via `{text, hit}` segments + x-for/x-text. Tests: CommandPaletteTest (4 pass). Screenshots in `docs/smart-search/screenshots/`. |
| WP-03 Deploy | done | 2026-12-20: image balaka:local rebuilt (previous kept as balaka:pre-search), V030 applied on live, app restarted. Logged-in smoke not run by the orchestrator (MFA). |

## Not done yet

- Account results have no detail page: URL is `/journals?accountId={id}` (ledger) when the user has `JOURNAL_VIEW`, else `/accounts`.
- Functional tests (profile `functional`) load `db/migration` too, so V030 creates pg_trgm there; nothing extra needed.

## Decisions

- WP-01: page/action `keywords` weigh like the title (not 0.6) so `gaji` ranks Penggajian first; the group name stays secondary (0.6).
- WP-01: non-document types carry no date, so no recency boost for them; hits with no date sort before dated ones on equal score (pages before records).
- WP-01: a non-blank query with no usable token (`%%%`) returns no groups; only a blank query returns quick actions.
- WP-01: final score is clamped to 0.99 for non-exact matches so an exact code (1.0) is always first.
- WP-02: no per-row type hint on the right (group labels already name the type; keeps rows uncluttered).
- WP-02: ACTION items are not stored in recents (they already appear under Aksi cepat); pages and records are.
- WP-02: Enter pressed while a debounced search is pending opens the first hit of that search, not the stale row on screen.
- WP-02: recents with a url that is not a same-origin path are ignored (localStorage is user-editable).
