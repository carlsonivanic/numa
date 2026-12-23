# Parity: old pages in Numa

Every destination of the old sidebar (`git show 4f430a54:src/main/resources/templates/layouts/main.html`) and where it is now.

- **Numa** = a native screen.
- **Tools** = the Tools page (`/preferences/tools`, its own sidebar item; in More on phones) opens the server page. Search (Ctrl+K) also finds them.

| Old page | Now |
|---|---|
| /dashboard | Numa `/` |
| /self-service/payslips, /self-service/profile | Numa `/me` |
| /self-service/bukti-potong | Numa `/me`; Tools "My Bupot PPh 21" |
| /transactions | Numa `/money` |
| /drafts | Numa `/money?status=DRAFT`; Tools "Receipt drafts" |
| /journals | Tools "Journal list" |
| /amortization | Numa `/money/scheduled?tab=spread` |
| /recurring | Numa `/money/scheduled` |
| /bank-reconciliation | Numa `/money/matching`; Tools "Bank file formats" |
| /assets | Numa `/stock/equipment` |
| /assets/verification | Tools "Equipment check" |
| /assets/disposals | Tools "Equipment disposal" |
| /evidence/missing | Tools "Missing proof" |
| /evidence/requirements | Tools "Proof rules" |
| /evidence/bank-statements | Tools "Bank statement archive" |
| /evidence/audit-pack | Tools "Audit pack" |
| /contracts | Tools "Contracts" |
| /clients | Numa `/sales/customers` |
| /quotations, /invoices | Numa `/sales` |
| /projects | Numa `/sales/projects` |
| /vendors | Numa `/purchases/vendors` |
| /bills | Numa `/purchases` |
| /reports | Numa `/insights/reports`; Tools "All reports" and the single report pages |
| /reports/aging/receivables | Numa `/sales/owed`; Tools |
| /reports/aging/payables | Numa `/purchases/owe`; Tools |
| /reports/tax-export | Numa `/taxes` (PPN, PPh); Tools "Tax export" |
| /reports/spt-checklist | Tools "SPT checklist" |
| /reports/self-test | Tools "Tax self-test" |
| /reports/tax-check | Tools "Monthly tax check" |
| /transactions/tax-details/bulk | Tools "Bulk tax details" |
| /withholding | Tools "Withholding" |
| /sales-tax-chain | Tools "Sales tax chain" |
| /tax-audit, /tax-audit/cases, /tax-audit/archive | Tools "Tax audit workspace", "Tax audit cases", "Tax document archive" |
| /tax-profile | Tools "Tax profile" |
| /statements/shareholder | Tools "Shareholder statement" |
| /analysis-reports | Tools "Analysis reports" |
| /decisions | Tools "Decisions" |
| /alerts | Numa `/preferences/alerts`; Tools "Alert rules", "Alert history" |
| /products | Numa `/stock`; Tools "Product categories" |
| /inventory/transactions | Numa `/stock/movements` |
| /inventory/stock | Numa `/stock`; Tools "Stock card" |
| /inventory/reports, /inventory/bom, /inventory/production | Tools "Stock reports", "Recipes (BOM)", "Production orders" |
| /employees | Numa `/team` |
| /payroll | Numa `/team/payroll`; Tools "Salary components" |
| /payroll/reconciliation | Tools "Payroll reconciliation" |
| /accounts | Numa `/preferences/categories`, `/insights/explore` |
| /templates | Tools "Entry templates" |
| /tags/types | Numa `/preferences/tags` (read); Tools "Tag types" (change) |
| /fiscal-periods | Numa `/preferences/months`; Tools "Close checks" |
| /settings | Numa `/preferences/company`, `/preferences/bank-accounts`; Tools "Export data", "Telegram", "About" |
| /users | Numa `/preferences/users`; Tools "User details and passwords" |
| /settings/mfa, /settings/devices, /settings/api-clients, /settings/import, /settings/data-subjects, /settings/audit-logs | Tools, groups "Security and access" and "Data and setup" |
| /account/password | Account menu; Tools "Password" |
| /roles | No page (the server returns 404). Roles are in `/preferences/users`. |
| /settings/security | No page (the server returns 404). See "Two-step login" and "Devices". |
