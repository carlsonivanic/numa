# Numa API contract (`/api/numa/**`)

Package `controller/api/numa` (+ `service/numa`). JSON, camelCase, money = JSON number, dates ISO. Lists that page: `{items, page, size, total}` (`page` from 0). Errors: existing `ApiExceptionHandler` shape. Authorization = user permissions (`Permission.*`), checked with `@PreAuthorize`. Existing `/api/**` endpoints work for a session too, because the session gets its `SCOPE_*` from `ApiScope.isGrantedTo(permissions)` per request (never stored in the session).
If a field cannot be filled from existing data, leave it out and note it here. The implemented shape in this file must stay true: update it when you change something.

## Part A (WP 1A)

### Session
`GET /session` (public) ->
`{status: ANONYMOUS|MFA_VERIFY|MFA_ENROLL|PASSWORD_CHANGE|OK, csrf:{headerName, parameterName, token}, user?:{username, fullName, email, roles[]}, permissions[], company?:{name, logoUrl|null, npwp, isPkp|null}, passwordResetEnabled}`
With status other than OK: no company, no permissions. Client flow: `POST /login` form (`username,password,remember-me`, csrf) with fetch, then `GET /session` again (new csrf). `MFA_VERIFY`: `POST /mfa-verify` form, then `/session`. `POST /logout`. MFA_ENROLL and PASSWORD_CHANGE: client links to the server pages `/settings/mfa?required=true`, `/account/password`. 429 = too many attempts.
Session calls to any other `/api/**` with status != OK -> 403 `{error: "mfa_required"|"mfa_enrollment_required"|"password_change_required"}`. Token calls stay as they are.

### Home
`GET /home` -> `{asOf, cash:{total, change30d, accounts:[{id,code,name,balance}], series:[{date,balance}] (daily, 12 months)}, months:[{month:"2026-12", moneyIn, moneyOut, income, expense, profit}] (12), receivable:{total,count,overdue,overdueCount}, payable:{same}, tasks:[{type: OVERDUE_INVOICES|BILLS_DUE|DRAFTS|BANK_MATCHING|TAX_DEADLINE|SCHEDULE_ENTRIES|ALERTS, count, amount?, label, dueDate?}], recent:[TransactionRow] (8)}`
Money in/out = movement of cash accounts, transfers between cash accounts excluded.

### Accounts and Explore
- `GET /accounts?asOf=` -> `[{id, code, name, type: ASSET|LIABILITY|EQUITY|REVENUE|EXPENSE, parentId, isHeader, active, isCashBank, normalBalance, balance, balance12m:[12 month-end numbers], role: RECEIVABLE|PAYABLE|OUTPUT_TAX|INPUT_TAX|null, lastEntryDate}]`. Header balance = sum of children. Revenue/expense balance = current year.
- `GET /accounts/{id}/overview?from&to&grain=DAY|WEEK|MONTH` -> `{account, from, to, opening, closing, increase, decrease, series:[{date, balance, increase, decrease}], breakdown:[{kind: ACCOUNT|CLIENT|VENDOR, id, label, amount, count}] (counter-accounts; for role RECEIVABLE/PAYABLE also `parties` with open balance per client/vendor), entryCount}`. Signs follow the account's normal balance: positive = normal. Header accounts aggregate all descendants.
- `GET /accounts/{id}/entries?from&to&q&counterAccountId&page&size` -> page of `{entryId, transactionId, date, number, description, increase, decrease, runningBalance, counterAccounts:[name], source?:{type, id, number}}` newest first.

### Transactions
- `TransactionRow` = `{id, number, date, description, status: DRAFT|POSTED|VOID, direction: IN|OUT|TRANSFER|NONE, amount, accountName (cash account), categoryName (main counter account), source?:{type,id,number}, hasDocuments}`
- `GET /transactions?q&from&to&accountId&categoryId&status&direction&page&size`, plus `summary:{in,out}` for the filter.
- `GET /transactions/{id}` -> row + `{notes, referenceNumber, lines:[{accountId, code, name, debit, credit, memo}], documents:[{id,name,contentType,size}], createdBy, createdAt, postedBy, postedAt, void?:{reason,at,by}, bankMatch?:{reconciliationId, matched}, canEdit, canVoid}`
- `POST /money` `{kind: IN|OUT|TRANSFER, date, amount, accountId, categoryId? | toAccountId?, description, notes?, referenceNumber?, saveAsDraft?:false}` + `Idempotency-Key` header -> `TransactionRow`. Creates and posts through the existing services. `PUT /money/{id}` edits a draft.
- Document upload/view/delete: use the existing endpoints; add session-safe ones only where missing.

### Owed to you / You owe
- `GET /receivables?asOf` -> `{total, buckets:{current,d1_30,d31_60,d61_90,over90}, ledgerBalance, difference, parties:[{id, code, name, total, overdue, oldestDue, buckets, documents:[{id, number, date, due, total, paid, balance, daysOverdue, status}]}]}` sorted by overdue, then total.
- `GET /payables?asOf` same with vendors and bills.
- `GET /clients/{id}/overview` -> `{client:{all fields}, billed, paid, open, overdue, avgDaysToPay|null, months:[{month,billed,paid}], documents:[SalesRow]}`; `GET /vendors/{id}/overview` same with bills.

### Sales (quotes + invoices)
- `SalesRow` = `{kind: QUOTE|INVOICE, id, number, clientId, clientName, title, date, due|validUntil, total, balance, stage: QUOTE_DRAFT|QUOTE_SENT|QUOTE_ACCEPTED|QUOTE_REJECTED|QUOTE_EXPIRED|INVOICE_DRAFT|INVOICE_SENT|PARTLY_PAID|OVERDUE|PAID|CANCELLED, linkedQuoteNumber?, linkedInvoiceNumber?}`. Quotes that became invoices are not in the default list.
- `GET /sales?group=ALL|QUOTES|TO_PAY|OVERDUE|PAID|DRAFTS&q&clientId&from&to&page&size` -> page + `counts:{per group}` + `totals:{open, overdue, paidThisMonth}`.
- `GET /sales/{kind}/{id}` -> row + `{client, lines:[{description, quantity, unitPrice, taxRate, taxAmount, amount, productId?, incomeAccountId?}], subtotal, tax, notes, terms, signerName, signerTitle, projectId?, payments:[{id,date,amount,pph23Withheld,method,reference,transactionId?}], entries:[{transactionId, number, status, date, amount}], documents, timeline:[{at, type, text}], faktur?:{number,date}, printUrl, actions:[allowed action names]}`
- `POST /sales/quotes`, `PUT /sales/quotes/{id}`, `POST /sales/invoices`, `PUT /sales/invoices/{id}` same body: `{number?, clientId, date, dueDate|validUntil, projectId?, notes, terms, signerName, signerTitle, lines:[{description, quantity, unitPrice, taxRate?, productId?, incomeAccountId?}]}`.
- `POST /sales/quotes/{id}/{send|accept|reject|convert|duplicate}`, `DELETE /sales/quotes/{id}`; `POST /sales/invoices/{id}/{send|cancel}`, `DELETE /sales/invoices/{id}`.
- `POST /sales/invoices/{id}/payments` `{date, amount, accountId?, alreadyInBooks:false, method, pph23Withheld?, reference?, notes?}` + `Idempotency-Key`; `DELETE /sales/invoices/{id}/payments/{paymentId}` (voids its entry).

### Purchases (bills)
Same pattern: `GET /bills?group=ALL|DRAFTS|TO_PAY|OVERDUE|PAID`, `GET /bills/{id}`, `POST`, `PUT /{id}`, `POST /{id}/{approve|cancel}`, `DELETE /{id}`, payments. Line has `expenseAccountId`. Stage: DRAFT|TO_PAY|PARTLY_PAID|OVERDUE|PAID|CANCELLED. Add `vendorInvoiceNumber`.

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
