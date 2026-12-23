# Tools revamp: work packages

Order: WP-1 and WP-2 at the same time (Java/templates and React). Then the area packages, with separate paths. Then the lead's gap pass.

| WP | Scope | Paths |
|---|---|---|
| 1 | Shell, kit, labels bean, `dev/rebuild.sh`, shared fragments; pilot pages: `/contracts` (list, form, detail) and the PPN family | `layouts/main.html`, `fragments/{kit,tool-tabs}.html`, `frontend/src/app.css`, `static/{img,js}`, `reports/fragments/*`, `contracts/*`, `reports/ppn-*.html`, `KIT.md` |
| 2 | Tools page, sidebar entry, families, recent | `web/**` |
| 3 | A. Monthly tax | `tax-calendar`, `withholding`, `sales-tax-chain`, `reports/{tax-check,tax-export,pph23-*}`, `transactions/tax-details-bulk` |
| 4 | B. Yearly tax | `reports/{spt-checklist,self-test,rekonsiliasi-fiskal,tax-summary,fiscal-closing}`, `tax-profile`, `pph21-calculator`, `bpjs-calculator`, `fiscal-periods`, `close-checks` |
| 5 | C. Proof and audits | `evidence`, `tax-audit`, `statements/shareholder`, `fragments/document-list` |
| 6 | D. Books | `journals`, `templates`, `drafts`, `tags`, `decisions`, `analysis-reports`, `fragments/{journal-ledger,draft-table,template-*,formula-help}` |
| 7 | E. Reports | `reports/{index,period,project-profitability,client-*,tag-summary,depreciation,aging-*,trial-balance,income-statement,balance-sheet,cash-flow}` |
| 8 | F. Stock, pay, equipment, alerts | `inventory`, `products/categories*`, `salary-components`, `payroll/reconciliation`, `self-service/bukti-potong`, `assets/{verification,disposal*,dispose,categories}`, `alerts` |
| 9 | G. System | `account`, `settings` (not company and bank forms), `users`, `import`, `bank-reconciliation/parser-configs` |

Acceptance for each: rules 4, 10 and 11 of `BUILDER-RULES.md` hold for every page in the scope.

## WP-10 Old pages that the new screens still open

Found in review: tools and native screens link to these pages, and they are still Indonesian with the old look.

- Scope: `transactions/{form,journal-entry-form,detail,void}`, `payroll/{payment-reclassify,payment-bank-line}`, `assets/{detail,form}`, `statements/{client,vendor}`, `accounts/form`, `invoices/detail`, `error/*`, and the fragments that only they use.
- Service messages that tools show and that are still Indonesian: decisions, fiscal adjustment drafts and review reasons, fiscal period, close checks, evidence, tax inquiry, bank statement archive. The REST API returns some of them too: change the text only, never a code or a field.
- Print, PDF and Excel stay as they are.
- Acceptance: rules 4, 10 and 11 of `BUILDER-RULES.md`. "Use template" and "New journal entry" work from start to posted entry at 390 px.
