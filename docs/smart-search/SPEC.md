# Smart Search (Cmd+K) - Spec

Global command palette for Balaka. Press Cmd+K (macOS) or Ctrl+K (others) on any page, type anything, and get the most relevant pages, actions and records, even when the words are not exact.

## 0. Locked decisions

- No LLM and no embeddings. "Smart" = typo tolerance, synonyms (Indonesian + English), prefix/acronym match, code and amount recognition, and ranking. Runs fully on the server and Postgres, works offline, costs nothing per query.
- Retrieval uses PostgreSQL `pg_trgm` (new migration `V030__global_search.sql`: `CREATE EXTENSION IF NOT EXISTS pg_trgm` + GIN trigram indexes). Re-ranking happens in Java.
- One endpoint: `GET /search/palette?q=...` (web session auth, JSON). No REST API (`/api/...`) version in v1.
- Every result is filtered by the user's authorities, on the server. The UI never receives a record the user cannot open.
- UI language: Indonesian, like the rest of the app. Alpine.js **CSP build**: components live in `static/js/alpine-components.js` (`Alpine.data(...)`), no inline JS expressions beyond what the CSP build parses, every inline `<script>` needs `th:attr="nonce=${cspNonce}"`.
- Empty query shows: recent items (localStorage, max 8) + quick actions.

## 1. What can be found

| Type (`type`) | Source | Match fields | Authority | URL |
|---|---|---|---|---|
| `PAGE` | static registry in Java (every sidebar link) | title, group, keywords/synonyms | same as the sidebar link | the page |
| `ACTION` | static registry (create transaction, new invoice, new bill, new client, new vendor, new product, new journal entry, new employee, payroll run, ...) | title, keywords | the matching `*_CREATE`/`*_EDIT` authority used by that form's controller | the form URL |
| `ACCOUNT` | `chart_of_accounts` | code, name | `ACCOUNT_VIEW` | account detail page |
| `TRANSACTION` | `transactions` | transaction number, description, reference, amount | `TRANSACTION_VIEW` | `/transactions/{id}` |
| `INVOICE` | `invoices` | number, client name, amount | `INVOICE_VIEW` | invoice detail |
| `BILL` | `bills` | number, vendor name, amount | `BILL_VIEW` | bill detail |
| `CLIENT` | `clients` | code, name | `CLIENT_VIEW` | client detail |
| `VENDOR` | `vendors` | code, name | `VENDOR_VIEW` | vendor detail |
| `PRODUCT` | `products` | code, name | `PRODUCT_VIEW` | product detail |
| `EMPLOYEE` | `employees` | employee id, name (only if not encrypted) | `EMPLOYEE_VIEW` | employee detail |
| `ASSET` | `fixed_assets` | code, name | `ASSET_VIEW` | asset detail |
| `PROJECT` | `projects` | code, name | `PROJECT_VIEW` | project detail |
| `TEMPLATE` | `journal_templates` | name, category | `TEMPLATE_VIEW` | template detail |

Builders must verify each table/column/URL in the code (entity + controller) before using it. If a type has no detail page, link to its list page filtered by search.

## 2. Result JSON

```json
{
  "query": "gaji okt",
  "groups": [
    {
      "type": "PAGE",
      "label": "Halaman",
      "items": [
        {"type": "PAGE", "id": "nav-payroll", "title": "Penggajian", "subtitle": "SDM", "url": "/payroll", "score": 0.91, "matched": ["gaji"]}
      ]
    }
  ],
  "tookMs": 12
}
```

- Groups ordered by their best item score. Max 5 items per group, max 30 items total. Pages/actions group max 6.
- `subtitle` = secondary info (code, date, amount formatted `Rp 7.464.600`, client name). Never PII (NIK, NPWP, bank account, salary).
- `matched` = query tokens that matched, for client-side highlighting.

## 3. Smart matching rules

Query pipeline (`SearchQuery.parse`):
1. Normalize: lowercase, strip diacritics, collapse whitespace. Max 100 chars; longer is truncated.
2. Tokenize on whitespace and punctuation, but keep codes intact: account codes `\d+(\.\d+)+` (`1.1.03`), document numbers with dashes (`INV-2025-001`, `TRX-...`).
3. Amount recognition: `7464600`, `7.464.600`, `7,46jt`, `7.5 jt`, `7,5juta`, `500rb`, `500k`, `1,2m`/`1.2 miliar` -> numeric amount. Matches records with amount within +-1% (exact match ranks higher).
4. Date hints (optional, cheap): month names Indonesian+English (`okt`, `oktober`, `oct`), `2025`, `des 2025` -> boost records in that month/year; never filter them out.
5. Synonym expansion from a dictionary (`SearchSynonyms`, plain Java map, ~60 entries) e.g. `gaji->payroll,penggajian,salary`; `hutang->utang,payable,bill,tagihan`; `piutang->receivable,invoice`; `faktur->invoice,tagihan`; `pajak->tax,ppn,pph`; `stok->inventory,persediaan,stock`; `karyawan->pegawai,employee,staff`; `beban->expense,biaya`; `pendapatan->revenue,penjualan,income`; `aset->asset,aktiva,harta`; `penyusutan->depreciation`; `bank->rekening,kas`; `jurnal->journal,entry`; `laporan->report`; `neraca->balance sheet`; `laba rugi->profit loss,pnl`; `pemasok->vendor,supplier`; `pelanggan->klien,client,customer`. Synonym match scores 0.85 of a direct match.
6. Typo tolerance: per token, Damerau-Levenshtein distance <= 1 for tokens of 4-7 chars, <= 2 for 8+ chars; tokens under 4 chars need prefix match. Typo match scores 0.7 of direct.

Scoring (`SearchScorer`, pure Java, unit-tested), per candidate, 0..1:
- Exact code/number match = 1.0 (always first).
- Per query token, best match against candidate fields: exact word 1.0 > word prefix 0.9 > synonym 0.85 > substring 0.75 > typo 0.7 > trigram similarity (from DB) scaled 0..0.6. Candidate score = mean over tokens, with a 0.5 penalty factor for each token that matched nothing.
- Field weight: title/code 1.0, subtitle/secondary 0.6.
- Type prior: PAGE/ACTION +0.05, recent records +0.05 (created/updated within 90 days), DRAFT/VOID records -0.05.
- Drop candidates under 0.35.
- Ties: newer first, then shorter title.

Retrieval: each entity provider runs one SQL query (trigram `%`/`word_similarity` on its match fields OR `ILIKE` prefix on code/number OR amount range) with `LIMIT 20`, ordered by similarity. Set `pg_trgm.word_similarity_threshold` per query (`SET LOCAL` or `word_similarity(...) > 0.3` in the WHERE). Typo and synonym expansions are added to the SQL as extra OR terms (expanded tokens, max 8). Providers run sequentially; total budget 150 ms p95 on 50k transactions.

## 4. UI

- Trigger: Cmd+K / Ctrl+K anywhere (also when focus is in an input), and `/` when focus is NOT in an input. Visible trigger button in the top bar (desktop: search-field look with "Cari... ⌘K" hint; mobile: magnifier icon in the mobile header).
- Modal: centered, max-w-xl, top 15vh, input at top, results grouped with small group labels, each row = icon per type + title (matched tokens bold) + subtitle (muted, one line, truncated) + type hint on the right. Footer hint: `↑↓ pilih · Enter buka · Esc tutup`.
- Keyboard: arrow up/down moves across groups, Enter opens, Cmd/Ctrl+Enter opens in new tab, Esc closes, Tab does nothing special. Mouse hover sets active row.
- Debounce 120 ms; drop out-of-order responses (seq counter like `searchPicker`). Loading = subtle spinner in input, not a skeleton. Empty result: "Tidak ada hasil untuk “...”" + hint "Coba kata lain atau kode akun".
- Recent: on open of any result, store `{type,id,title,subtitle,url}` in localStorage `balaka-search-recent` (dedupe, max 8). Show under "Terakhir dibuka" when query is empty, plus "Aksi cepat" (top 5 ACTION entries the user can do; server returns them for `q=""`).
- Accessibility: `role="dialog"` `aria-modal`, input `role="combobox"` with `aria-activedescendant`, list `role="listbox"`, focus returns to the previous element on close.
- Style: follow existing Tailwind tokens (`primary-*`, gray), compact rows (h-10), no boxes-in-boxes, no badges/pills per row.

## 5. Never

- Never return a record or page the user lacks the authority for (check on the server, per type).
- Never search or return encrypted columns or PII (NIK, NPWP, bank account numbers, salary amounts, payslip values).
- Never run user input as SQL text: bind parameters only. Escape `%`/`_` in ILIKE patterns.
- Never send the query to any external service.
- No unbounded queries: every provider has `LIMIT`.

## 6. Out of scope (v1)

- LLM / natural-language questions ("berapa laba bulan lalu").
- Searching document archive full text (tax-audit archive keeps its own search).
- REST API endpoint, saved searches, search analytics.
- Server-side recent history (localStorage only).

## 7. Decisions log

- 2026-12-20: No LLM; deterministic ranking (cheap, private, fast). Can add an "Ask AI" row later.
- 2026-12-20: pg_trgm over in-memory index: data lives in Postgres, no cache invalidation needed.
- 2026-12-20: JSON + Alpine instead of an HTMX fragment: keyboard navigation and recents are client-side state.

## 8. Open questions

- None blocking.
