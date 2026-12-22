# Numa API contract (`/api/numa/**`)

Package `controller/api/numa` (+ `service/numa`). JSON, camelCase, money = JSON number, dates ISO. Lists that page: `{items, page, size, total}` (`page` from 0). Errors: existing `ApiExceptionHandler` shape. Authorization = user permissions (`Permission.*`), checked with `@PreAuthorize`. Existing `/api/**` endpoints work for a session too, because the session gets its `SCOPE_*` from `ApiScope.isGrantedTo(permissions)` per request (never stored in the session).
If a field cannot be filled from existing data, leave it out and note it here. The implemented shape in this file must stay true: update it when you change something.

## Part A (WP 1A)

### Session
`GET /session` (public) ->
`{status: ANONYMOUS|MFA_VERIFY|MFA_ENROLL|PASSWORD_CHANGE|OK, csrf:{headerName, parameterName, token}, user?:{username, fullName, email, roles[]}, permissions[], company?:{name, logoUrl|null, npwp, isPkp|null}, passwordResetEnabled}`
With status other than OK: no company, no permissions. Client flow: `POST /login` form (`username,password,remember-me`, csrf) with fetch, then `GET /session` again (new csrf). `MFA_VERIFY`: `POST /mfa-verify` form, then `/session`. `POST /logout`. MFA_ENROLL and PASSWORD_CHANGE: client links to the server pages `/settings/mfa?required=true`, `/account/password`. 429 = too many attempts.
Session calls to any other `/api/**` with status != OK -> 403 `{error: "mfa_required"|"mfa_enrollment_required"|"password_change_required"}`. Token calls stay as they are.

### Conventions (Part A)
- All paths are under `/api/numa`. Writes need the CSRF header (`csrf.headerName: csrf.token`).
- Errors: `{error, message, fieldErrors, timestamp}`. 400 = validation, 403 = permission, 409 = state does not allow it. Show `message`. Messages from the old shared services can be Indonesian.
- Lists: `?page&size` (default size 50, max 200).
- `null` fields: treat a missing field and `null` the same.
- `DELETE` of a document returns 204 with no body. Every other write returns the new detail of the object.
- Invoice numbers contain `/`. Do not build URLs from numbers. Use `printUrl`.

### Home
`GET /home` (`DASHBOARD_VIEW`)
```json
{"asOf":"2030-01-15",
 "cash":{"total":15000000,"change30d":-250000,
   "accounts":[{"id":"uuid","code":"1.1.01","name":"Bank A","balance":15000000}],
   "series":[{"date":"2029-01-16","balance":12000000}]},
 "months":[{"month":"2030-01","moneyIn":5000000,"moneyOut":3000000,"income":4000000,"expense":2500000,"profit":1500000}],
 "receivable":{"total":2000000,"count":3,"overdue":500000,"overdueCount":1,"ledgerBalance":2000000},
 "payable":{"total":0,"count":0,"overdue":0,"overdueCount":0,"ledgerBalance":1200000},
 "tasks":[{"type":"OVERDUE_INVOICES","count":1,"amount":500000,"label":"1 invoice is overdue"}],
 "recent":["TransactionRow, max 8"]}
```
`cash.series` is daily, 365 points. `months` has 12 items, oldest first. Task `type`: `OVERDUE_INVOICES|BILLS_DUE|DRAFTS|BANK_MATCHING|TAX_DEADLINE|SCHEDULE_ENTRIES|ALERTS`; `amount`, `dueDate` optional.
Money in/out = movement of cash accounts. Transfers between cash accounts are excluded.

### Accounts and Explore
- `GET /accounts?asOf=` (`ACCOUNT_VIEW`) -> array of `{id, code, name, type: ASSET|LIABILITY|EQUITY|REVENUE|EXPENSE, parentId, isHeader, active, isCashBank, normalBalance: DEBIT|CREDIT, balance, balance12m:[12], role: RECEIVABLE|PAYABLE|OUTPUT_TAX|INPUT_TAX|null, lastEntryDate}`. Header balance = sum of children. Revenue/expense balance = current year. Without `REPORT_VIEW` the balances are null.
- `GET /accounts/{id}/overview?from&to&grain=DAY|WEEK|MONTH` (`ACCOUNT_VIEW` + `REPORT_VIEW`). Default grain: DAY up to 62 days, WEEK up to 200, else MONTH.
```json
{"account":{"id":"uuid","code":"1.1.05","name":"Receivable","type":"ASSET","parentId":"uuid","isHeader":false,"active":true,"isCashBank":false,"normalBalance":"DEBIT"},
 "from":"2029-02-01","to":"2030-01-15","opening":1000000,"closing":1400000,"increase":900000,"decrease":500000,
 "series":[{"date":"2029-02-28","balance":1100000,"increase":100000,"decrease":0}],
 "breakdown":[{"kind":"ACCOUNT","id":"uuid","label":"Sales","amount":900000,"count":4}],
 "parties":[{"kind":"CLIENT","id":"uuid","label":"PT Contoh","amount":1400000,"count":2}],
 "entryCount":8}
```
`parties` only for role RECEIVABLE/PAYABLE (open balance per client/vendor). Positive = normal side of the account. Header accounts include all descendants. Revenue/expense: closing entries excluded, opening 0.
- `GET /accounts/{id}/entries?from&to&q&counterAccountId&page&size` -> `{items:[{entryId, transactionId, date, number, description, increase, decrease, runningBalance, counterAccounts:[name], source?:{type,id,number}}], page, size, total}`, newest first. `entryId` equals `transactionId`.

### Transactions
- `TransactionRow` = `{id, number, date, description, status: DRAFT|POSTED|VOID, direction: IN|OUT|TRANSFER|NONE, amount, accountName (cash account), categoryName (main counter account), source?:{type,id,number}, hasDocuments}`. `source.type`: `INVOICE|BILL|INVOICE_PAYMENT|BILL_PAYMENT|...`; for payments `source.id` is the invoice or bill id.
- `GET /transactions?q&from&to&accountId&categoryId&status&direction&page&size` (`TRANSACTION_VIEW`) -> `{items, page, size, total, summary:{in,out}}`.
- `GET /transactions/{id}` -> row + `{notes, referenceNumber, createdBy, createdAt, postedBy, postedAt, lines:[{accountId, code, name, debit, credit}], documents:[{id,name,contentType,size}], void?:{reason,at,by}, bankMatch?:{reconciliationId, matched}, canEdit, canVoid}`. Lines have no memo (not in the data model).
- `POST /money` (`TRANSACTION_CREATE`) + optional `Idempotency-Key` header:
```json
{"kind":"OUT","date":"2030-01-15","amount":150000,"accountId":"cash-uuid","categoryId":"expense-uuid",
 "description":"Office supplies","notes":null,"referenceNumber":null,"saveAsDraft":false}
```
`kind` `IN|OUT` needs `categoryId`; `TRANSFER` needs `toAccountId`. Returns the detail of the transaction. No future date when it posts. A user without `TRANSACTION_POST` gets a draft. The same key returns the same transaction.
- `PUT /money/{id}`: same body, drafts only (409 for posted).
- Documents of a transaction: use the existing `/api` document endpoints.

### Owed to you / You owe
- `GET /receivables?asOf` (`CLIENT_VIEW`+`INVOICE_VIEW`), sorted by overdue, then total:
```json
{"total":1400000,"buckets":{"current":900000,"d1_30":500000,"d31_60":0,"d61_90":0,"over90":0},
 "ledgerBalance":1400000,"difference":0,
 "parties":[{"id":"uuid","code":"C001","name":"PT Contoh","total":1400000,"overdue":500000,"oldestDue":"2030-01-01",
   "buckets":{"current":900000,"d1_30":500000,"d31_60":0,"d61_90":0,"over90":0},
   "documents":[{"id":"uuid","number":"INV/2030/0001","date":"2029-12-15","due":"2030-01-01","total":500000,"paid":0,"balance":500000,"daysOverdue":14,"status":"OVERDUE"}]}]}
```
`difference` = total - ledger balance. Old entries booked by hand can make it non-zero.
- `GET /payables?asOf` (`VENDOR_VIEW`+`BILL_VIEW`): same shape with vendors and bills.
- `GET /clients/{id}/overview` -> `{client:{id, code, name, contactPerson, email, phone, address, notes, npwp, nitku, nik, idType, active}, billed, paid, open, overdue, avgDaysToPay|null, months:[{month,billed,paid}] (12), documents:[SalesRow]}`; `GET /vendors/{id}/overview`: same with `vendor` and bill rows.

### Sales (quotes + invoices)
- `SalesRow` = `{kind: QUOTE|INVOICE, id, number, clientId, clientName, title, date, due (invoice) | validUntil (quote), total, balance, stage: QUOTE_DRAFT|QUOTE_SENT|QUOTE_ACCEPTED|QUOTE_REJECTED|QUOTE_EXPIRED|INVOICE_DRAFT|INVOICE_SENT|PARTLY_PAID|OVERDUE|PAID|CANCELLED, linkedQuoteNumber?, linkedInvoiceNumber?}`. `balance` is 0 for quotes, drafts and cancelled.
- `GET /sales?group=ALL|QUOTES|TO_PAY|OVERDUE|PAID|DRAFTS&q&clientId&from&to&paidFrom&paidTo&page&size` (`INVOICE_VIEW`) -> `{items, page, size, total, counts:{ALL,QUOTES,TO_PAY,OVERDUE,PAID,DRAFTS}, totals:{open, overdue, paidThisMonth}}`. `ALL` excludes quotes that became invoices; `QUOTES` includes them.
- `GET /sales/{kind}/{id}` (`kind` = `quote(s)|invoice(s)`, any case) -> row fields + this:
```json
{"client":{"id":"uuid","code":"C001","name":"PT Contoh","idType":"TIN","active":true},
 "lines":[{"description":"Consulting","quantity":2,"unitPrice":500000,"taxRate":11,"taxAmount":110000,"amount":1000000,"productId":null,"incomeAccountId":"uuid","expenseAccountId":null}],
 "subtotal":1000000,"tax":110000,"notes":null,"terms":null,"signerName":null,"signerTitle":null,"projectId":null,
 "payments":[{"id":"uuid","date":"2030-01-10","amount":500000,"pph23Withheld":10000,"method":"TRANSFER","reference":null,"transactionId":"uuid"}],
 "entries":[{"transactionId":"uuid","number":"TRX-1","status":"POSTED","date":"2030-01-05","amount":1110000}],
 "documents":[{"id":"uuid","name":"po.pdf","contentType":"application/pdf","size":1234}],
 "timeline":[{"at":"2030-01-05T09:00:00","type":"CREATED","text":"Created"}],
 "faktur":{"number":"010.000-30.00000001","date":"2030-01-05"},
 "printUrl":"/invoices/print?number=INV%2F2030%2F0001",
 "actions":["RECORD_PAYMENT","CANCEL"]}
```
`actions`: invoice `EDIT|SEND|RECORD_PAYMENT|CANCEL|DELETE`; quote also `ACCEPT|REJECT|CONVERT|DUPLICATE`. They follow state and permissions. An invoice has no `terms` (null). Its `title` is the first line description. `payments[].transactionId` is absent for old or "already in books" payments.
- `POST /sales/quotes`, `PUT /sales/quotes/{id}`, `POST /sales/invoices`, `PUT /sales/invoices/{id}`: `{number?, clientId, date, dueDate (invoice) | validUntil (quote), projectId?, title?, notes?, terms?, signerName?, signerTitle?, lines:[{description, quantity, unitPrice, taxRate?, productId?, incomeAccountId?, expenseAccountId?}]}`. `incomeAccountId` must be a REVENUE or LIABILITY account. An empty `number` gives an automatic number (see "Next number" in Part B). Invoices ignore `title` and `terms`. Edit drafts only.
- `POST /sales/quotes/{id}/{send|accept|reject|convert|duplicate}`: `reject` takes `{reason}`; `convert` returns the new **invoice** detail; `duplicate` returns the new quote. `DELETE /sales/quotes/{id}`.
- `POST /sales/invoices/{id}/send` posts the revenue entry (draft without `TRANSACTION_POST`). `POST .../cancel` voids posted entries (needs `TRANSACTION_VOID`), refused while payments exist. `DELETE /sales/invoices/{id}`.
- `POST /sales/invoices/{id}/documents` multipart `file` -> 201 with the existing document response.
- `POST /sales/invoices/{id}/payments` + `Idempotency-Key` -> invoice detail:
```json
{"date":"2030-01-10","amount":500000,"accountId":"cash-uuid","alreadyInBooks":false,"method":"TRANSFER","pph23Withheld":10000,"reference":null,"notes":null}
```
`method`: `TRANSFER|CASH|CHECK|CREDIT_CARD|EWALLET|OTHER` (default `TRANSFER`). `amount` includes the withheld part. `accountId` is required unless `alreadyInBooks` is true (then no entry is made). Overpay is refused (400).
- `DELETE /sales/invoices/{id}/payments/{paymentId}` voids its entry and returns the invoice detail.

### Purchases (bills)
- `GET /bills?group=ALL|DRAFTS|TO_PAY|OVERDUE|PAID&q&vendorId&from&to&page&size` (`BILL_VIEW`), same listing shape as sales (no `QUOTES` count). Row: `{id, number, vendorInvoiceNumber, vendorId, vendorName, title, date, due, total, balance, stage: DRAFT|TO_PAY|PARTLY_PAID|OVERDUE|PAID|CANCELLED}`.
- `GET /bills/{id}` -> row + `{vendor, lines, subtotal, tax, notes, payments, entries, documents, timeline, actions: EDIT|APPROVE|RECORD_PAYMENT|CANCEL|DELETE}`.
- `POST /bills`, `PUT /bills/{id}`: `{number?, vendorId, vendorInvoiceNumber?, date, dueDate, notes?, lines:[{description, quantity, unitPrice, taxRate?, productId?, expenseAccountId}]}`.
- `POST /bills/{id}/{approve|cancel}`, `DELETE /bills/{id}`, `POST /bills/{id}/payments`, `DELETE /bills/{id}/payments/{paymentId}`: same rules as invoices. A non-zero `pph23Withheld` on a bill payment is refused: use the Withholding tool. Bill documents: see "Bill documents" in Part B.

## Part B (WP 1C)
Conventions of Part A apply. Every write returns the new object unless it says `204`. `[T]` = array of T. `Page<T>` = `{items:[T], page, size, total}` with params `page` (from 0), `size` (default 50, max 200).
`action` in a path is one of the listed words. Enum values are sent as written.

### Already in the old API (use these, no `/api/numa` copy)
| Need | URL |
|---|---|
| Month close checks | `GET /api/close-checks?from=2030-01-01&to=2030-01-31` -> `{from, to, checks:[{code, title, status: PASS\|WARNING\|NOT_APPLICABLE\|ERROR, message, findings:[{reference, date, description, amount, transactionId}]}]}`. Texts are Indonesian. |
| Tax filings | `GET /api/tax-filings?year=` (also `POST`, `PUT`, documents). |
| Asset categories | `GET /api/fixed-assets/categories` -> `[{id, code, name, description, depreciationMethod, usefulLifeMonths, depreciationRate, assetAccountCode, accumulatedDepreciationAccountCode, depreciationExpenseAccountCode}]` |
| Bank matching detail and actions | `/api/bank-reconciliation/**` |
| Journal templates (for scheduled entries) | `GET /api/templates`, `GET /api/templates/{id}` (lines give the ids for `accountMappings`) |
| Delete or download a document | `DELETE /api/documents/{docId}` (204), `GET /api/documents/{docId}` |

### Next number
- `GET /sales/next-number?kind=INVOICE|QUOTE` (`INVOICE_CREATE`, default INVOICE) -> `{number}`. This is what an empty `number` field gives now. It is not reserved.
- Rule: if at least 2 of the latest 5 documents (and at least half of them), not counting `INV-YYYYMM-NNNN` / `QUO-YYYYMM-NNNN` numbers, have the shape `PREFIX YEAR SEP NNNN` (for example `INV/2030/0012`), the next number continues it and starts at 0001 each year. Else `INV-YYYYMM-0001` / `QUO-YYYYMM-0001`. The rule also applies to the old server pages and to quote-to-invoice.

### Bill documents
- `POST /bills/{id}/documents` multipart `file` (`BILL_EDIT`) -> 201 `{id, originalFilename, contentType, fileSize, fileSizeFormatted, checksumSha256, uploadedAt, uploadedBy}`.
- `GET /bills/{id}/documents` (`BILL_VIEW`) -> array of the same.
- `GET /bills/{id}` now has these files in `documents` (before the files of its book entries).
- A file on a bill does not count in the "missing evidence" report.

### Scheduled entries (`RECURRING_VIEW`)
`Recurring` = `{id, name, description, amount, templateId, templateName, frequency: DAILY|WEEKLY|MONTHLY|QUARTERLY|YEARLY, dayOfMonth|null, dayOfWeek|null (1=Monday), startDate, endDate|null, nextRunDate, lastRunDate|null, status: ACTIVE|PAUSED|COMPLETED, skipWeekends, autoPost, totalRuns, maxOccurrences|null}`
- `GET /recurring?status&page&size` -> `Page<Recurring>`, sorted by name.
- `GET /recurring/{id}` -> `{recurring: Recurring, accountMappings:{templateLineId: accountId}, runs:[{scheduledDate, status: SUCCESS|FAILED|SKIPPED, transactionId|null, error|null}], upcoming:[date] (max 5, empty unless ACTIVE)}`
- `POST /recurring` (`RECURRING_CREATE`), `PUT /recurring/{id}` (`RECURRING_EDIT`): `{name, templateId, amount (>0), description, frequency, dayOfMonth?, dayOfWeek?, startDate, endDate?, skipWeekends, autoPost, maxOccurrences?, accountMappings?: {templateLineId: accountId}}`. Returns the detail. `PUT` replaces all mappings. 409 for COMPLETED.
- `POST /recurring/{id}/{pause|resume|complete}` (`RECURRING_EDIT`) -> detail. 409 in the wrong state.
- `DELETE /recurring/{id}` (`RECURRING_DELETE`) -> 204.

### Projects (`PROJECT_VIEW`)
`Project` = `{id, code, name, clientId|null, clientName|null, status: ACTIVE|COMPLETED|ARCHIVED, contractValue|null, budgetAmount|null, startDate|null, endDate|null, progress (sum of weightPercent of completed milestones)}`
- `GET /projects?status&clientId&q&page&size` -> `Page<Project>`, sorted by code.
- `GET /projects/{id}` -> `ProjectDetail` = `{project: Project, description, milestones:[{id, sequence, name, description, weightPercent, targetDate, actualDate, status: PENDING|IN_PROGRESS|COMPLETED}], paymentTerms:[{id, sequence, name, percentage|null, amount|null, calculatedAmount, dueTrigger: ON_SIGNING|ON_MILESTONE|ON_COMPLETION|FIXED_DATE, milestoneId|null, dueDate|null, invoices:[InvoiceRef]}], invoices:[InvoiceRef]}`; `InvoiceRef` = `{id, number, status: DRAFT|SENT|PARTIAL|PAID|OVERDUE|CANCELLED, total, date}`.
- `POST /projects` (`PROJECT_CREATE`), `PUT /projects/{id}` (`PROJECT_EDIT`): `{code, name, clientId?, description?, contractValue?, budgetAmount?, startDate?, endDate?}` -> detail. Duplicate code = 400. On `PUT`, no `clientId` keeps the client.
- No project delete. `POST /projects/{id}/{complete|archive|reactivate}` (`PROJECT_EDIT`) -> detail.
- `GET /projects/{id}/profitability?from&to` (also `REPORT_VIEW`) -> `{from, to, income:[{accountId, code, name, amount}], expense:[same], totalIncome, totalExpense, profit, marginPercent}`
- Milestones (`PROJECT_EDIT`, each returns the project detail): `POST /projects/{id}/milestones`, `PUT /projects/{id}/milestones/{mid}` with `{sequence?, name, description?, weightPercent? (0-100), targetDate?}`; `POST .../{mid}/{start|complete|reset}` (`complete` can make revenue book entries, as the old page does); `DELETE .../{mid}`.
- Payment terms (`PROJECT_EDIT`, each returns the project detail): `POST /projects/{id}/payment-terms`, `PUT /projects/{id}/payment-terms/{tid}` with `{sequence?, name, percentage?, amount?, dueTrigger, milestoneId?, dueDate?}` (`PUT` replaces all); `DELETE .../{tid}`.
- `POST /projects/{id}/payment-terms/{tid}/invoice` (`INVOICE_CREATE`) -> `{invoiceId}`: a new draft invoice. 409 if the project has no client. The draft has one line: term name, quantity 1, the term amount, and the income account of the project's newest invoice line. With no earlier line the account is empty; choose one before you send it.

### Months (`FISCAL_PERIOD_VIEW`, writes `FISCAL_PERIOD_MANAGE`)
`Month` = `{id, year, month, status: OPEN|MONTH_CLOSED|TAX_FILED, monthClosedAt, monthClosedBy, taxFiledAt, taxFiledBy, notes, drafts (draft entries dated in the month)}`
- `GET /periods?year=` -> `[Month]` (only months that exist; empty = offer "generate").
- `POST /periods/generate-year?year=` -> the 12 months (keeps existing ones).
- `POST /periods/{id}/close` body `{notes?}` (409 if drafts exist or not OPEN), `/file-tax` `{notes?}` (only from MONTH_CLOSED), `/reopen` `{reason}` -> `Month`.

### Settings (`SETTINGS_VIEW`, writes `SETTINGS_EDIT`)
- `GET /settings/company` -> `{companyName, companyAddress, companyPhone, companyEmail, taxId, npwp, nitku, fiscalYearStartMonth, currencyCode, signingOfficerName, signingOfficerTitle, industry, quotationValidityDays, quotationDefaultTerms, receivableAccountId, payableAccountId, outputTaxAccountId, inputTaxAccountId, isPkp, pkpSince, logoUrl|null}`
- `PUT /settings/company`: same fields without `isPkp`, `pkpSince`, `logoUrl` (read only). Full replace: send back every field you got. Required: `companyName`, `fiscalYearStartMonth` (1-12), `quotationValidityDays` (1-3650).
- `POST /settings/company/logo` multipart `file` (PNG, JPG, GIF, WebP, max 2 MB), `DELETE /settings/company/logo` -> company. Image: `GET /settings/company/logo`.
- `GET /settings/bank-accounts` -> `[Bank]`; `Bank` = `{id, bankName, bankBranch, accountNumber, accountName, currencyCode, isDefault, active, glAccountId|null, glAccountName|null}`
- `POST /settings/bank-accounts`, `PUT /settings/bank-accounts/{id}`: `{bankName, bankBranch?, accountNumber, accountName, currencyCode?, isDefault, glAccountId?}` -> `Bank`. `glAccountId` = an ASSET account (not a group); it marks that account as cash/bank. On `PUT` without it the link stays. Duplicate number = 400.
- `POST /settings/bank-accounts/{id}/{default|activate|deactivate}` -> `Bank`. `DELETE /settings/bank-accounts/{id}` -> 204.

### Users (`USER_VIEW`; only ADMIN has it)
`User` = `{id, username, fullName, email|null, active, roles:[ADMIN|OWNER|ACCOUNTANT|STAFF|AUDITOR|CONSULTANT|EMPLOYEE], mfaEnabled, passwordChangeRequired}`
- `GET /users?q&page&size` -> `Page<User>`. `GET /users/{id}`. `GET /users/roles` -> `[{role, name, description}]`.
- `POST /users` (`USER_CREATE`): `{username (3-100), fullName, email?, roles:[..] (at least 1), password}`. A weak password = 400 with the rule in `message`. The new user must change the password at first sign-in.
- `PUT /users/{id}` (`USER_EDIT`): same without `password`. `POST /users/{id}/toggle-active` (409 for your own user).
- `POST /users/{id}/reset-password` `{newPassword, confirmPassword}` (409 for your own user: link to `/account/password`). `POST /users/{id}/mfa-reset`.
- `DELETE /users/{id}` (`USER_DELETE`) -> 204. 400 for your own user.

### Reports (`REPORT_VIEW`)
- `GET /reports/profit-loss?from&to&compare=NONE|PREVIOUS|LAST_YEAR`, `GET /reports/cash-flow?from&to&compare=`
- `GET /reports/balance-sheet?asOf&compare=`, `GET /reports/trial-balance?asOf&compare=`
```json
{"type":"balance-sheet","from":null,"to":"2030-03-31",
 "compare":{"mode":"PREVIOUS","from":null,"to":"2030-02-28"},
 "sections":[{"key":"assets","label":"What you own","total":700,"compareTotal":400,
   "rows":[{"accountId":"uuid","code":"1","name":"Assets","level":0,"isTotal":true,"amount":700,"compareAmount":400,"debit":null,"credit":null}]}],
 "totals":[{"key":"assets","label":"Total you own","amount":700,"compareAmount":400}],
 "balanced":true,
 "exports":{"pdf":"/reports/balance-sheet/export/pdf?asOfDate=2030-03-31","excel":"/reports/balance-sheet/export/excel?asOfDate=2030-03-31"}}
```
- For an `asOf` report `from` is null and `to` = `asOf`. `compare` is null with `NONE`, and then every `compare*` field is null.
- Rows are in tree order; indent by `level`. `isTotal` = a group row, its amount is the sum of the rows below it: do not add it again. Zero rows are left out.
- Signs: `amount` is positive on the normal side of its section. A contra account (for example accumulated depreciation) is negative.
- Sections / total keys: profit-loss `income`, `expense` / `income`, `expense`, `profit` (closing entries excluded). balance-sheet `assets`, `liabilities`, `equity` / those three + `liabilitiesAndEquity`; `equity` has rows with `accountId` null for profit not yet moved to equity. trial-balance `accounts` / `debit`, `credit`; rows also have `debit`, `credit`. cash-flow `operating`, `investing`, `financing` / `opening`, `netChange`, `closing`; rows have `accountId` null and `name` = the journal template name (Indonesian).
- `balanced` only for balance-sheet and trial-balance, else null.
- `exports` are server downloads (old layout, Indonesian, no comparison column; need `REPORT_VIEW`).
- PREVIOUS: the same number of months (or days) before; for `asOf`, one month earlier. A month end stays a month end.

### Insights
`GET /insights/overview?from&to` (`REPORT_VIEW`, max 10 years) -> `{from, to, income, expense, profit, months:[{month:"2030-01", income, expense, profit}], topCustomers:[{id, name, amount (invoiced with tax), count}], topExpenseCategories:[{id (account), name, amount, count}], topProducts:[{id, name, quantity, amount (before tax)}]}` (max 5 each, closing entries excluded).

### Bank matching list
`GET /bank-matching` (`BANK_RECONCILIATION_VIEW`) -> `[{bankAccountId, glAccountId|null, bankName, accountName, unmatched, statements:[{id, from, to, filename, importedAt, items, unmatched, reconciliationId|null, status: DRAFT|IN_PROGRESS|COMPLETED|null}]}]`, newest statement first. `unmatched` = lines not matched yet. New imports: old page `/bank-reconciliation`.

### Taxes
- `GET /taxes/overview?year=` (`TAX_REPORT_VIEW`) -> `{year, deadlines:[{deadlineId, name (Indonesian), year, month (tax period), dueDate, completed, overdue, dueSoon, completionId|null, completedDate|null, referenceNumber|null}], months:[{month:"2030-01", bookedPphFinal, invoicePaymentsReceived, ppnOut, ppnIn, ppnNet}] (12)}`
  - `deadlines`: last month's and this month's tax periods, sorted by date. `year` does not change them.
  - `bookedPphFinal` = posted entries on expense accounts named "PPh Final". `invoicePaymentsReceived` = invoice payments by payment date. It is NOT the legal tax base: money booked by manual entries is not in it. Do not label it "tax base".
  - `ppnNet` positive = pay, negative = refund.
- `POST /taxes/deadlines/{deadlineId}/complete` (`TAX_CALENDAR_MANAGE`) `{year, month, completedDate, referenceNumber?, notes?}` -> 204 (400 if already done). `DELETE /taxes/completions/{completionId}` -> 204.

### Alerts, tags, products
- `GET /alerts` (`ALERT_VIEW`) -> open alerts `[{id, type, severity: INFO|WARNING|CRITICAL, message (Indonesian), triggeredAt}]`. `POST /alerts/{id}/acknowledge` (`ALERT_ACKNOWLEDGE`) -> 204.
- `GET /tags` (`TAG_VIEW`) -> active tags `[{id, code, name, typeId, typeName}]`. `GET /transactions/{id}/tags` -> same shape. `PUT /transactions/{id}/tags` (`TRANSACTION_EDIT`) `{tagIds:[uuid]}` (full replace) -> same shape.
- `DELETE /products/{id}` (`PRODUCT_DELETE`) -> 204. 409 if it has stock movements or is in a recipe; 400 if not found. Then offer "deactivate" (`POST /api/products/{id}/deactivate`).

### My pay (EMPLOYEE)
404 `message` when the user is not linked to an employee.
- `GET /me/payslips?year=` (`OWN_PAYSLIP_VIEW`; no `year` = all years) -> `[{id, period:"2030-01", grossSalary, totalDeductions, pph21, netPay, pdfUrl}]`
- `GET /me/profile` (`OWN_PROFILE_VIEW`), `PUT /me/profile` (`OWN_PROFILE_EDIT`) `{phone, address, bankName, bankAccountNumber, bankAccountName}` (full replace) -> `{employeeId, name, email, jobTitle, department, phone, address, bankName, bankAccountNumber, bankAccountName}`

### Search
`GET /search?q=` (signed in; results follow permissions) -> flat list, best first, max 5 per type: `[{type: ACCOUNT|TRANSACTION|INVOICE|BILL|CLIENT|VENDOR|PRODUCT|EMPLOYEE|ASSET|PROJECT|TEMPLATE, id, title, subtitle, url|null}]`. `url` is set only for ASSET and TEMPLATE (old server pages). For other types build the app route from `type` + `id`. `subtitle` can contain a raw status word (`PAID`). Empty `q` = empty list. The app's own pages and actions are not in the result.

## Changes in WP 3C
Adopt these in `web/`.

**Vendor and employee**
- `PUT /api/vendors/{id}` from a session: a missing or null `npwp, nik, bankName, bankAccountNumber, bankAccountName, address, notes` keeps the stored value; `""` clears. The response has `npwpMasked`/`nikMasked`. Never send a masked value back (400). A Bearer token still replaces the vendor.
- `PUT /api/employees/{id}` (all callers): every missing optional field keeps the stored value; `""` clears. `resignDate` is still replaced.
- Employee responses mask `npwp`, `nikKtp` and `bankAccountNumber` (`****1234`) and add `address, bankName, bankAccountName, notes, active`. Requests accept `bankName, bankAccountNumber, bankAccountName, notes`. A masked value = 400.
- `GET /api/employees?active=false` gives the inactive people.
- New: `POST /api/numa/employees/{id}/{activate|deactivate}` (`EMPLOYEE_EDIT`) -> `{id, active}`.
- Payroll, employee, salary component and benefit-in-kind endpoints accept a user with payroll rights and no tax rights.

**Payroll**
- A run uses each person's salary components. `baseSalary` of calculate applies only to people without a `GAPOK` component.
- Payroll detail adds `fixedAllowances, variableAllowances, nonTaxableIncome, otherDeductions`.
- A cancelled run does not block a new run of the same month.
- V035 adds the missing payroll and asset templates and accounts.

**New and changed shapes**
- `GET /clients?q&active&page&size` (`CLIENT_VIEW`+`INVOICE_VIEW`) and `GET /vendors?...` (`VENDOR_VIEW`+`BILL_VIEW`) -> `{items:[{id, code, name, contactPerson, email, phone, active, lastDocumentDate|null, open, overdue}], page, size, total}`.
- `GET /sales`: `paidFrom`, `paidTo` keep invoices with a payment in that range (use with `group=PAID`).
- Home `receivable`/`payable` add `ledgerBalance` (the account in the books; `total` is the open documents).
- Project rows add `billed`, `paid`. Bank matching rows add `glAccountId`. `GET /api/fixed-assets` rows add `monthlyDepreciation`; asset detail fills `purchaseTransactionId` with the acquisition entry.
- Quote `printUrl` is now `/quotations/print?number=...`. Use it as given.
- `POST /api/inventory/{purchases|sales}` accept `accountId` (cash or bank account). With it, a user with `TRANSACTION_POST` also saves the entry to the books (`journalStatus: POSTED`); without it the entry stays a draft.
- `POST /api/amortization/schedules/{id}/entries/post-all` posts only entries due up to today; `?until=YYYY-MM-DD` or `?all=true` changes that.

**Behaviour**
- Activity has no blank Rp 0 invoice rows; draft rows show the category of their chosen account.
- Same-day timeline events are in the order of the steps.
- A quote converted to an invoice has the note `From quote <number>`.
- Error messages of invoice, quote, bill, payment, entry, stock, payroll, month and evidence checks are short English. Show `message` as given.
