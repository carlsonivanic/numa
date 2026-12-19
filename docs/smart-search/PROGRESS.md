# Smart Search - Progress

| WP | Status | Notes |
|---|---|---|
| WP-01 Backend search engine | done | `GET /search/palette?q=` (package `com.artivisi.accountingfinance.search`: `SearchQuery`, `SearchSynonyms`, `SearchScorer`, `SearchPageRegistry`, `GlobalSearchService`, `GlobalSearchController`, `SearchResponse`). V030 = pg_trgm + 21 GIN trigram indexes. Providers are rows in one table in `GlobalSearchService`. Auth: path falls under `anyRequest().authenticated()` (anonymous gets 401), per-type VIEW authority checked in the service. Tests: SearchQueryTest, SearchScorerTest, GlobalSearchServiceTest, GlobalSearchControllerTest (29 pass). SpotBugs: no findings in the new package (needed `.search.` in the EI_EXPOSE exclusion). Deviations: see below. |
| WP-02 Command palette UI | todo | |
| WP-03 Deploy | todo | |

## Not done yet

- Account results have no detail page: URL is `/journals?accountId={id}` (ledger) when the user has `JOURNAL_VIEW`, else `/accounts`.
- Functional tests (profile `functional`) load `db/migration` too, so V030 creates pg_trgm there; nothing extra needed.

## Decisions

- WP-01: page/action `keywords` weigh like the title (not 0.6) so `gaji` ranks Penggajian first; the group name stays secondary (0.6).
- WP-01: non-document types carry no date, so no recency boost for them; hits with no date sort before dated ones on equal score (pages before records).
- WP-01: a non-blank query with no usable token (`%%%`) returns no groups; only a blank query returns quick actions.
- WP-01: final score is clamped to 0.99 for non-exact matches so an exact code (1.0) is always first.
