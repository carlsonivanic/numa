# Numa: spec

Numa = a new product built on a copy of Balaka (Apache-2.0). Backend = this Spring Boot repo (business logic stays).
Frontend = a new React app in `web/`. Live: https://numa.kkvj.my.id. Balaka and its data are never touched.

## 0. Locked decisions
1. Own copy: repo `~/project/numa`, own database (snapshot of Balaka data), own containers. No link back to Balaka.
2. `web/`: Vite + React 19 + TypeScript + Tailwind 4 + shadcn/ui + TanStack Query + React Router. Static files served by Caddy, same origin as the backend, login by session cookie. No Node server in production.
3. UI language: English, ASD-STE100. Indonesian tax words stay as they are (PPN, PPh, NPWP, Faktur, Bupot). User data (account names, descriptions) is shown as stored. Printed quotes and invoices stay Indonesian. Money: `Rp 1.234.567` (id-ID), dates `21 Dec 2026`.
4. Light theme only.
5. Daily work is native React. Specialist pages (tax audit, rules, imports, parser setup ...) open in the old server pages with a Numa skin (slim top bar with "Back to Numa", Numa colours, no old sidebar). They are listed in Tools (own sidebar item, and in More on phones). No feature is lost.
6. Beginner first: plain word is the label, the accounting word is in an info popover ("Accountants call this accounts receivable").

## 1. Navigation (complete list, one level)
| Sidebar | Route | Tabs inside |
|---|---|---|
| Home | `/` | |
| Transactions | `/money` | All, Accounts, Bank matching, Scheduled |
| Sales | `/sales` | Quotes and invoices, Customers, Owed to you, Projects |
| Purchases | `/purchases` | Bills, Vendors, You owe |
| Stock | `/stock` | Products, Movements, Equipment |
| Team | `/team` | People, Payroll |
| Taxes | `/taxes` | Overview, Filings, PPN, PPh |
| Insights | `/insights` | Overview, Explore, Reports |
| (bottom) Tools | `/preferences/tools` | |
| (bottom) Settings | `/preferences` | Company, Bank accounts, Categories, Months, Users |

- Sidebar items hide when the user has no permission. There is no top bar on desktop: the sidebar holds the toggle, search (Cmd/Ctrl+K), one "New" button, the sections, Tools, Settings, the account and the app version (commit day and commit).
- "New" menu, same list on mobile: Money in, Money out, Move money, Manual journal, Quote, Invoice, Bill, Customer, Vendor.
- Mobile (< 768 px): bottom tab bar Home, Transactions, [+], Sales, More. [+] opens the New sheet. More = list of the other sections, Tools and Settings. Detail pages push with a back chevron.
- Search accepts everyday words in English and Indonesian, questions ("cara tambah jurnal"), half words and typing mistakes. Pages and forms: `web/src/features/search/catalog.ts` (add names there, and a case in `catalog.test.ts`). Records: server, package `search`.
- Report period: one picker with a year, Q1 to Q4, each month, or own dates. In the URL: `period=2026`, `2026-Q3`, `2026-09`, `custom`.
- Own-payslip users (EMPLOYEE role) see only "My pay" (`/me`).

SPA routes are ONLY: `/`, `/signin`, `/money`, `/sales`, `/purchases`, `/stock`, `/team`, `/taxes`, `/insights`, `/preferences`, `/me`, `/more` and their children. Every other path belongs to the backend. Never add an SPA route that collides with an old server route.

## 2. Plain words
| Accounting | Numa label |
|---|---|
| Accounts receivable / piutang | Owed to you |
| Accounts payable / hutang | You owe |
| Journal entry | Book entry; the form is "Manual journal" |
| Post | Save to books |
| Void | Cancel entry |
| Bank reconciliation | Bank matching |
| Chart of accounts | Categories (income, expense) and Accounts (bank, assets, debts) |
| Debit / credit | Only in "Book entry" detail; elsewhere "in/out" or "up/down" |
| Fixed asset, depreciation | Equipment, loss of value |
| Amortization / deferral | Spread over months |
| Fiscal period, close | Month, lock month |
| Income statement / balance sheet / cash flow / trial balance | Profit and loss / What you own and owe / Cash flow / Account check |

## 3. Key flows
1. **Quote to paid in one flow.** One list "Quotes and invoices". One form with a switch Quote | Invoice. One detail page with a stepper: Quote, Accepted, Invoice, Paid. The page always shows ONE next action (Mark as sent, Accepted, Make invoice, Record payment). A quote that became an invoice opens the same page; the quote stays reachable from it.
2. **Record money.** Sheet: amount first (large), then account, category, date, note, attachment. Saves and books in one step. No template, no debit/credit.
3. **Record payment** on an invoice or bill: amount (default = balance), account the money went to/came from, date. Numa makes the book entry. Option "Already in the books" records the payment without a new entry (use after a bank import).
4. **Explore any account.** Pick any account: balance chart (1M 3M 6M 1Y All), money up/down bars, who or what makes up the balance, entries. Click a point, a bar or a breakdown row and the entry list filters. Click an entry: side panel, no page change.
5. **Owed to you.** Total, age bar (not due, 1-30, 31-60, 61-90, 90+), customers. Expand a customer in place to see invoices. Click an invoice: side panel with lines, payments, book entries, Record payment.
6. **Home to-do.** Only items that need action, each with a number and one tap: overdue invoices, bills to pay, drafts, bank lines to match, tax dates, entries that wait in schedules.

## 4. Logic fixes against Balaka
| # | Problem in Balaka | Numa |
|---|---|---|
| L1 | Dashboard adds only positive months/accounts and only active accounts; closing entry zeroes December | Income, expense and profit = signed sums over all accounts, closing entries excluded |
| L2 | Recording an invoice/bill payment does not touch the books | Payment posts Dr bank (+ Dr PPh 23 credit) Cr receivable, or Dr payable Cr bank, linked to the payment; optional "already in the books" |
| L3 | Sending an invoice leaves a draft book entry that a beginner never posts | Send posts it (user must have TRANSACTION_POST, else it stays a draft and the UI says so) |
| L4 | Cancelling an invoice/bill leaves its book entries | Drafts are deleted, posted ones voided; blocked while payments exist |
| L5 | Partly paid invoices past due are not shown as overdue | "Overdue" is computed from due date and balance |
| L6 | An invoice line needs a product or sending fails | A line can have an income category without a product |
| L7 | Two payments at the same time can exceed the total | Row lock on the document |
| L8 | `/api` did not check the second factor (it was token-only) | Session calls to `/api` need MFA done and password change done |

## 5. Native vs Tools
Tools (server pages, Numa skin) are at `/preferences/tools`. Ten groups by job; desktop has the group list at the left, phones open a group with `?group=`. Recent and search across all tools. A family (PPN, PPh 23, Calculators, Equipment, Alerts, Tax audit, Proof, Late payments, Customers) is one row; search finds each of its pages. The list is `web/src/features/preferences/tools-data.ts`.
- Monthly tax: tax calendar, withholding, PPN, PPh 23, sales tax chain, monthly tax check, tax export, bulk tax details.
- Yearly tax: SPT checklist, self-test, fiscal reconciliation, tax profile, tax summary, calculators, year-end closing, close checks.
- Proof and audits: proof, bank statement archive, contracts, audit pack, tax audit, shareholder statement.
- Books: journal list, entry templates, receipt drafts, decisions, analysis reports.
- Reports: all reports, period report, profit per project, customers, late payments, totals per tag, depreciation.
- Stock and production: recipes (BOM), production orders, stock reports, stock card, product categories, equipment.
- Pay: salary components, payroll reconciliation, my Bupot.
- Alerts and tags: alerts, tag types.
- Security and access: two-step login, password, users, devices, API clients, data subjects, audit log.
- Data and setup: import, export, bank file formats, Telegram, about.
