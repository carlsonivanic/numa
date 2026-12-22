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
 "receivable":{"total":2000000,"count":3,"overdue":500000,"overdueCount":1},
 "payable":{"total":0,"count":0,"overdue":0,"overdueCount":0},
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
- `GET /sales?group=ALL|QUOTES|TO_PAY|OVERDUE|PAID|DRAFTS&q&clientId&from&to&page&size` (`INVOICE_VIEW`) -> `{items, page, size, total, counts:{ALL,QUOTES,TO_PAY,OVERDUE,PAID,DRAFTS}, totals:{open, overdue, paidThisMonth}}`. `ALL` excludes quotes that became invoices; `QUOTES` includes them.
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
- `POST /sales/quotes`, `PUT /sales/quotes/{id}`, `POST /sales/invoices`, `PUT /sales/invoices/{id}`: `{number?, clientId, date, dueDate (invoice) | validUntil (quote), projectId?, title?, notes?, terms?, signerName?, signerTitle?, lines:[{description, quantity, unitPrice, taxRate?, productId?, incomeAccountId?, expenseAccountId?}]}`. `incomeAccountId` must be a REVENUE or LIABILITY account. An empty `number` gives an automatic number (format `INV-YYYYMM-0001`). Invoices ignore `title` and `terms`. Edit drafts only.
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
- `POST /bills/{id}/{approve|cancel}`, `DELETE /bills/{id}`, `POST /bills/{id}/payments`, `DELETE /bills/{id}/payments/{paymentId}`: same rules as invoices. A non-zero `pph23Withheld` on a bill payment is refused: use the Withholding tool. No upload endpoint for bill documents.

## Part B (WP 1C)
Thin JSON over existing services, same rules. Only what the REST API does not have yet:
- `/recurring` CRUD + pause/resume/complete. `/projects` CRUD + complete/archive/reactivate + milestones + payment terms + generate invoice + profitability.
- `/periods` list, generate-year, close, file-tax, reopen; close checks result per month.
- `/settings/company` get/put + logo; `/settings/bank-accounts` CRUD + default/activate; `/users` CRUD + reset password + mfa reset + toggle; roles list.
- `/reports/{profit-loss|balance-sheet|cash-flow|trial-balance}?from&to|asOf&compare=PREVIOUS|LAST_YEAR|NONE` (closing entries excluded in profit and loss) with rows `{accountId, code, name, level, isTotal, amount, compareAmount}`; report export URLs (existing PDF/Excel).
- `/insights/overview?from&to` -> income, expense, profit months; top customers; top expense categories; top products.
- `/bank-matching` list of statements and reconciliations per bank account with status and unmatched counts (detail uses the existing `/api/bank-reconciliation`).
- `/taxes/overview?year` -> next deadlines (with complete/undo), PPh Final base and amount per month, PPN out/in per month, filings status.
- `/alerts` open list + acknowledge. `/asset-categories` list. `/me/payslips`, `/me/profile`. `/search?q` (use the existing search service, return `{type,id,title,subtitle}` + server url for tools). Product delete. `/tags` list + set on a transaction.
