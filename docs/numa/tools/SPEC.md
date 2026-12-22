# Numa Tools revamp: spec

Owner request (2026-12-22): the Tools part is raw, not user friendly, and still looks like Balaka. Make the Tools page easier to navigate, and make each tool visually and practically easier to use. The mobile view must be good too.

## 0. Locked decisions
1. Tools stay server pages (Thymeleaf). The business logic is proven and stays as it is. The templates are rebuilt with Numa's shell and a server kit that looks exactly like the React kit (`web/src/components/kit`). A user must not see the difference between a tool and a native Numa screen.
2. All text in tools is English (ASD-STE100, words of `../SPEC.md` section 2). Tax words stay: PPN, PPh, NPWP, NITKU, Faktur, Bupot, SPT, Masa, DPP, PKP, PTKP, TER, BPJS, JKK, JKM, JHT, JP, NTPN, Coretax. User data stays as stored. PDF, Excel, XML and print pages do NOT change (Indonesian, for the tax office).
3. Tools gets its own place in the sidebar (above Settings) and in the phone "More" list. The route stays `/preferences/tools`, so no proxy change.
4. No capability is lost. Every link, action, export, filter, column and warning that exists today still exists. Merge and move: yes. Remove: no.
5. A tool shows its result at once. Year and month fields have a default (current year; the month that is due now). Changing a filter applies it: no "Show" button is needed (keep a submit button in `<noscript>` or visually small where a form has text fields).
6. Phone first: 360 and 390 px. No sideways page scroll. A table becomes a list of rows on phones; a wide figure table that must stay a table scrolls inside its group with a sticky first column.
7. Pages that have a native Numa screen are linked natively. See "Links" below.
8. One main action per page. Status = dot + word. No coloured panels, no box in a box, no capital-letter headings, no monospace numbers, no emoji.

## 1. Shell of server pages (WP-1)
Same as `web/src/components/shell/app-shell.tsx`, server-rendered in `layouts/main.html`:
- Desktop: sidebar 224 px (same items, icons, order, permission rules; Tools is active), collapsible with the same `numa-sidebar` localStorage key. Top bar with search button (opens the existing palette, in English), "New" menu, account menu. Content max 1120 px, padding 24 px.
- Phone: sticky top bar with back chevron, title that appears after scroll, search icon. Large title below. Bottom tab bar as in the app.
- Page header: optional tabs of the tool family, back link, h1, actions at the right.
- `layout(title, pageTitle, content, scripts)` keeps its signature: 193 templates call it. A page can put a back link and actions in its `pageTitle` fragment. No back link given = back to Tools.
- Print CSS keeps working.

## 2. Server kit (WP-1)
CSS component classes in `src/main/frontend/src/app.css` (`@layer components`), prefix `n-`, same metrics as the React kit. Fragments in `templates/fragments/kit.html`. Gallery at `docs/numa/tools/KIT.md`: one copy-paste example per piece. Icons: Phosphor regular as one SVG sprite `static/img/icons.svg` (`<svg class="n-icon"><use href="/img/icons.svg#caret-right"/></svg>`).

| Piece | What |
|---|---|
| `n-group`, `n-section` | white inset surface radius 14; section title above it |
| `n-row` | list row: leading icon, title, subtitle, value, meta, chevron |
| `n-table` | desktop table; on phones each `tr` is a row. `td` roles by `data-slot`: `title`, `sub`, `value`, `meta`, `actions`, `hide` |
| `n-scroll` | sideways scroll inside a group, first column sticky, edge fade |
| `n-stats` | one strip with 2 to 4 numbers and hairlines, not separate cards |
| `n-btn` (`-primary`, `-soft`, `-ghost`, `-danger`), `n-icon-btn` | 40 px, 32 px in rows, 44 px touch on phones |
| `n-field`, `n-input`, `n-select`, `n-money`, `n-check`, `n-switch`, `n-file` | label above, error below, 16 px input text; money input shows `1.234.567` and submits the plain number |
| `n-status` (`good`, `warn`, `bad`, `off`) | dot + word |
| `n-notice` (`info`, `warn`, `bad`) | one short line with an icon |
| `n-empty` | what this is + one action |
| `n-tabs` | underlined tabs, scroll on phones |
| `n-search` + filter popover | search field with the filter icon inside |
| `n-menu` | "..." menu for second-level actions (Edit, Delete, Print) |
| `n-kv` | label and value pairs |
| `n-steps` | numbered steps (import, close a year) |
| `period` fragment | ONE select: This month, Last month, This quarter, This year, Last year, each quarter and month of the 3 last years, Own dates. Own dates shows two date fields. Fills the same `startDate` and `endDate` parameters. Submits on change |
| `year` / `month` fragment | previous and next chevrons around a select |
| `export` fragment | one "Download" button with a menu: PDF, Excel, Print |
| confirm | delete, void and disable actions ask first in a dialog that says what happens |

Labels: bean `@ui` (class `UiLabels`). `@ui.label(enumValue)` gives the English word from `src/main/resources/labels/<area>.properties` (key `EnumClass.CONSTANT`), else a readable form of the constant. All files `labels/*.properties` are read; each builder has its own file. `@ui.money(n)` gives `Rp 1.234.567`, `@ui.number(n)` gives `1.234.567`, `@ui.date(d)` gives `21 Dec 2026`, `@ui.month(ym)` gives `Dec 2026`. Negative numbers use a minus sign.

## 3. Tools page (WP-2, React)
Question the page answers: "Which tool does my job?" Today it is one list of 68 links in random order.
- Groups by job, in this order, each with a Phosphor icon and a purpose of max 6 words: **Monthly tax**, **Yearly tax**, **Proof and audits**, **Books**, **Reports**, **Stock and production**, **Pay**, **Alerts and tags**, **Security and access**, **Data and setup**.
- A family of pages is ONE row and has tabs inside the tool: PPN (Summary, Faktur list, Cross-check), PPh 23 (Summary, Bupot list), Calculators (PPh 21, BPJS), Equipment (Check, Disposal, Categories), Alerts (Rules, History), Tax audit (Workspace, Cases, Archive), Proof (Missing, Rules), Late payments (Customers, Vendors), Customers (Profit, Ranking). Search still finds every page of a family by its own name and opens it directly.
- Desktop: list of groups at the left (sticky, scrolls the page, shows where you are), tools at the right in a two-column grid inside one white group per section, each with icon, name and one line of text.
- Phone: search field, "Recent", then the groups as rows (icon, name, first tool names). A group opens as its own page (`?group=`), back returns.
- "Recent": the last 4 tools the user opened, from localStorage. Hidden when empty. No pin feature.
- Search filters all tools at once and shows the group name at the right. Enter opens the first result.
- "These pages are in Indonesian" is removed here and in `features/taxes/overview.tsx`.

## 4. Tools: practical changes
Every tool gets the kit, English and phone layout. Beyond that:

**A. Monthly tax** - Tax calendar: next date first, overdue at the top, group by due date, "Mark as done" in place, year view as a 12-month grid that is a list on phones. Withholding: month stepper, three taxes as rows with what is left to pay, "New payment" main, deposit form in a disclosure "Record a deposit". Sales tax chain: only lines with a difference are open; long entry lists collapsed with a count. Monthly tax check: opens on the last finished month; differences first, matching lines collapsed. Tax export: one row per file (name, count, total, Download); the how-to steps collapsed. Bulk tax details: filter + rows. PPN and PPh 23 families: tabs, one formula block (out minus in = to pay).
**B. Yearly tax** - SPT checklist: progress "5 of 9 ready", open items first, each with the ONE link that fixes it, 12 month links collapsed; downloads together. Self-test: opens on last year; failed lines first with explanation in place. Fiscal reconciliation: three steps (book profit, corrections, taxable profit and tax), add form in a disclosure. Tax profile: form + what it means in rows. Tax summary: rows. Calculators: live-feeling form (money input, submits on change), result beside the form on desktop and under it on phones, big result number first. Year-end closing: steps Check, Preview, Close; one clear button with a confirm that says what happens. Close checks: month list with a status, open month shows failed checks first.
**C. Proof and audits** - Missing proof: rows with "Add file" in place. Rules: list first, "New rule" opens the form. Bank statements: account x month grid with a tap target per month: a missing month opens upload with account and month filled in; history collapsed. Contracts: list, end-soon status. Audit pack: one form, one button. Tax audit: opens on last year; cases as list with status; archive search. Shareholder statement: when no account has the role, say exactly how to fix it with a link.
**D. Books** - Journal list: account picker first, then ledger; when no account is chosen show the most used accounts as rows. Entry templates: list with search and category filter in the filter popover, favourites first, "Use" main action per row; the form in sections with plain names, and advanced formula help collapsed. Receipt drafts, Decisions, Analysis reports: list + detail. Tag types: a type and its tags on one page flow.
**E. Reports** - Reports menu, period report, project and customer profit, ranking, tag totals, depreciation, aging, and the four classic statements (`trial-balance`, `income-statement`, `balance-sheet`, `cash-flow`): period select, one number strip, one table, Download menu. When only one project or customer exists, choose it. Bars for ranking and tag totals (plain CSS width classes or `<progress>`; the CSP forbids inline style).
**F. Stock, pay, equipment, alerts** - Recipes, production orders (stepper Draft, Started, Done), stock reports, stock card, product categories, salary components, payroll reconciliation (a month is one row, open it to see entries), my Bupot, equipment check (one item = one row with what is missing as short text; the check form opens in place), disposals, equipment categories, alert rules (one list, switch + number + unit, saved on change with a visible "Saved"), alert history.
**G. System** - Two-step login, password, devices, API clients (scopes as a checklist grouped by area, not a text field to type in), bank file formats, import (steps, file name shown, typed confirm because it replaces ALL data), export, Telegram, data subjects, audit log (filter popover, rows on phones, plain event names), users, about.

## 5. Links
Server page with a native screen: link to the native one. Transaction `/money?tx=<id>`; invoice `/sales?doc=...`, bill, customer, vendor, product, employee, payroll run, equipment: read the `useDetailParam` names in `web/src/features/*` and list them in `KIT.md` (WP-1 does this). Keep a link to the old page only when the native page cannot do the action.

## 6. Out of scope
New features, schema changes, API changes, permission changes, PDF/Excel/print layouts, old pages that are fully replaced by native screens (they get the new shell and tokens, nothing more).

## Revision 1 (owner, 2026-12-23)
- "Make sure mobile view also good."
- "Fix the sidebar, this is not neat. Put the Cmd+K in the sidebar, the New button in the sidebar, the sidebar toggle at the top right of the sidebar, not bottom left. At the bottom I also need app version tracking."

Decision: the desktop top bar goes away in both shells (React and server). Sidebar from top to bottom: wordmark + toggle; New; Search; sections; Tools, Settings; account row; version line. The version line shows the release and the build, and opens the version details. Phones: the version is at the end of More.
