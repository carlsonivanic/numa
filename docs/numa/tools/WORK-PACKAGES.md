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
