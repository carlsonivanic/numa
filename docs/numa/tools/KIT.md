# Server page kit

Full examples: `templates/contracts/{list,detail,form}.html`, `templates/reports/ppn-*.html`.

## Page skeleton

```html
<html xmlns:th="http://www.thymeleaf.org" xmlns:sec="http://www.thymeleaf.org/extras/spring-security"
      th:replace="~{layouts/main :: layout('Contracts', ~{::#page-head}, ~{::section}, ~{::#scripts})}" lang="en">
<body>
  <div id="page-head" class="n-head">
    <a data-back class="n-back" th:href="@{/contracts}"><svg class="n-icon" aria-hidden="true"><use href="/img/icons.svg#caret-left"/></svg>Contracts</a>
    <h1 id="page-title">Title</h1>
    <div class="n-actions" sec:authorize="hasAuthority('X')"><a class="n-btn n-btn-soft">New contract</a></div>
    <nav th:replace="~{fragments/tool-tabs :: ppn('summary')}"></nav>
  </div>
  <section class="n-stack n-narrow">
    <th:block th:replace="~{fragments/kit :: flash}"></th:block>
    ...
  </section>
```

- Leave out what you do not need. No `[data-back]`: the header shows "Tools". On phone the back link moves into the top bar by itself.
- No scripts: pass `~{}` as the 4th argument.
- `n-narrow` for reading width. Leave it out for wide lists.
- Trap: a `${...}` inside `th:replace` or layout arguments must not contain the word `new ` (Thymeleaf throws). Write `${x == null} ? 'New contract' : 'Edit contract'`, not `${x == null ? 'New contract' : 'Edit contract'}`.

## Blocks

```html
<div class="n-section"><h2>Invoices</h2><div class="n-group">...</div></div>   <!-- title + white card -->
<div class="n-section-head"><h2>Title</h2><a class="n-btn n-sm">Add</a></div>
<div class="n-group n-pad">free content</div>
<dl class="n-kv"><div><dt>Label</dt><dd>Value</dd></div><div class="n-total"><dt>Total</dt><dd>Rp 0</dd></div></dl>
<div class="n-stats"><div class="n-stat">...</div></div>
<ol class="n-steps"><li class="n-done">Step</li><li>Step</li></ol>
<div class="n-row"><span class="n-row-lead">icon</span><span class="n-row-main"><a class="n-row-title">Name</a><span class="n-row-sub">Sub</span></span>
  <span class="n-row-end"><span class="n-row-value">Rp 0</span><span class="n-row-meta">meta</span></span><svg class="n-icon n-chevron">..</svg></div>   <!-- add n-wrap to let text wrap -->
<span class="n-status n-good">Paid</span>   <!-- n-good n-warn n-bad, or none -->
```

Also: `n-toolbar`, `n-phone-only`, `n-desktop-only`, `num` (tabular digits). Colours: `text-muted text-good text-warn text-bad text-primary bg-surface border-line`. Sizes: `text-caption text-section`.

## Buttons

`n-btn` plus `n-btn-primary` (one per page), `-soft`, `-ghost`, `-danger`, `-link`; `n-sm`; `n-bad-text`.
Icon only: `<button class="n-icon-btn n-sm" aria-label="Remove">` (`n-on` = active).

## Icons

`<svg class="n-icon" aria-hidden="true"><use href="/img/icons.svg#plus"/></svg>` or `~{fragments/kit :: icon('plus')}`.
Names = Phosphor, kebab-case. Missing one: add it in `web/scripts/sprite.mjs`, run `node scripts/sprite.mjs` in `web/`.

## Tables

```html
<div class="n-group"><table class="n-table" aria-label="Contracts">
  <thead><tr><th scope="col">Title</th><th scope="col" class="n-num">Amount</th></tr></thead>
  <tbody><tr>
    <td data-slot="title"><a data-row-link th:href="...">Name</a></td>      <!-- row click -->
    <td data-slot="sub">Customer</td>
    <td data-slot="value" class="n-num">Rp 0</td>
    <td data-slot="meta" data-label="DPP">Rp 0</td>                          <!-- data-label prints before value on phone -->
    <td data-slot="actions">row menu</td>
    <td class="n-desktop-only">K-1</td>
  </tr></tbody>
</table></div>
```

Phone: each row becomes `title value actions / sub meta actions`. A cell with no `data-slot` is hidden on phone. A single `<td colspan="7">` (empty row) stays visible. `tfoot` works the same way.
Very wide table that cannot stack: `<div class="n-scroll"><table class="n-table ...">`. Old tables without `n-table` already scroll.

## Kit fragments (`fragments/kit`)

| Call | Notes |
|---|---|
| `:: flash` | `successMessage`, `errorMessage` |
| `:: notice('warn', 'Text')` | info good warn bad |
| `:: empty('No contracts yet', 'Body or null', @{/x/new}, 'New contract')` | body, href, label may be null. Inside `n-group` |
| `:: period('range')` / `('as-of')` | in a GET form; sends `startDate`/`endDate` or `asOfDate`. `reports/fragments/period-selector` renders the same |
| `:: year('year', ${year})` / `:: month('month', ${month})` | stepper in a GET form, submits itself |
| `:: export(pdfUrl, excelUrl, printUrl)` | "Download" menu; pass null for missing |
| `:: tab(href, 'Label', active)` | inside `<nav class="n-tabs" aria-label="...">` |
| `:: search('q', ${q}, 'Search products', ~{::#filters}, filterCount)` | in a GET form; filters may be null |
| `:: pagination(${page}, @{/x(q=${q})})` | Spring `Page` |

Filters block: `<div id="filters"><label class="n-field">...select name="status"...</label></div>`.
In tests, open the menu first: click `#btn-download`.

Tool tabs (`fragments/tool-tabs`): `ppn(summary|faktur|crosscheck)`, `pph23(summary|bupot)`, `calculators(pph21|bpjs)`, `equipment(check|disposals|categories)`, `alerts(rules|history)`, `tax-audit(workspace|cases|archive)`, `proof(missing|rules)`, `late-payments(customers|vendors)`, `customers(profit|ranking)`. Permissions are inside.

## Row menu (raw markup)

```html
<details class="n-menu">
  <summary class="n-icon-btn n-sm" aria-label="More actions"><svg class="n-icon" aria-hidden="true"><use href="/img/icons.svg#dots-three"/></svg></summary>
  <div class="n-menu-panel">
    <a class="n-menu-item" href="...">Edit</a>
    <div class="n-menu-sep"></div>
    <button type="submit" class="n-menu-item n-danger">Delete</button>
  </div>
</details>
```

On phone it opens as a bottom sheet.

## Forms

```html
<form method="post" th:action="@{/x}" class="n-group n-form">
  <label class="n-field"><span class="n-label">Name</span><input class="n-input" name="name"><span class="n-hint">Hint</span><span class="n-error" th:errors="*{name}"></span></label>
  <div class="n-form-grid">two fields side by side</div>
  <select class="n-select"></select> <textarea class="n-textarea"></textarea> <input type="file" class="n-file">
  <label class="n-check"><input type="checkbox"> Label</label>   <!-- or n-switch -->
  <div class="n-money"><span>Rp</span><input class="n-input" name="amount" data-money></div>
  <div class="n-form-foot"><a class="n-btn" href="...">Cancel</a><button class="n-btn n-btn-primary">Save contract</button></div>
</form>
```

`data-money` shows `1.234.567` and submits the plain number under the same `name` (a hidden input takes the name; the `id` stays on the visible one). Do not combine with Alpine `x-model`.

Thymeleaf refuses a bean call inside `th:data-*`: compute it in `th:with` first.

## Confirm

On a `form`, submit button, link or htmx element (the dialog is already in the layout):
`data-confirm="Remove this link?" data-confirm-text="What happens." data-confirm-label="Remove link"`. Button is red; `data-confirm-tone="primary"` for safe actions.
Playwright: click the action, then `#n-confirm [data-confirm-ok]` (no browser dialog).

## Small hooks (`js/tools/kit.js`)

`data-autosubmit` (submit on change), `data-print` (window.print), `.no-print`.

## Area JS

`static/js/tools/<area>.js`. No inline handlers, no `style=`. Alpine is the CSP build: register with `Alpine.data` inside `document.addEventListener('alpine:init', ...)`.

```html
<th:block id="scripts"><script th:src="@{/js/tools/stock.js}" th:attr="nonce=${cspNonce}"></script></th:block>
```

Put the block in `<body>`, outside `section`, and pass `~{::#scripts}` to the layout. No `defer`: the script must run before the deferred Alpine starts.

## Text and formats (bean `ui`)

`${@ui.money(x)}` → `Rp 1.234` / `−Rp 1.234` (U+2212, NBSP after Rp). `@ui.number(x)`, `@ui.date(d)` → `21 Dec 2026`, `@ui.month(m)`, `@ui.label(enumValue)`.
Labels: `resources/labels/<area>.properties`, lines `EnumClass.CONSTANT=Words`.

## Links into the React app

| Target | URL |
|---|---|
| Entry | `/money?tx=<id>` |
| Invoice, quote | `/sales/invoice/<id>`, `/sales/quote/<id>` (or `/sales?doc=invoice:<id>`, `quote:<id>`) |
| Bill | `/purchases/bill/<id>` (or `/purchases?doc=bill:<id>`) |
| Customer, vendor, project | `/sales/customers/<id>`, `/purchases/vendors/<id>`, `/sales/projects/<id>` |
| Stock | `/stock?product=<id>`, `/stock/movements?movement=<id>`, `/stock/equipment?asset=<id>` |
| Team | `/team?person=<id>`, `/team/payroll/<runId>` (`?person=<id>`) |
| Money | `/money/scheduled?repeat=<id>` or `?spread=<id>`, `/money/accounts?account=<id>`, `/money/matching?statement=<id>` |
| Settings | `/preferences/users?user=<id>`, `/preferences/bank-accounts?bank=<id>`, `/preferences/categories?category=<id>`, `/preferences/months?month=<id>` |
| Taxes, reports | `/taxes/filings?filing=<id>`, `/insights/reports?report=<id>` |
| New | `/money?new=in|out|transfer|journal`, `/sales?new=quote|invoice`, `/purchases?new=bill`, `/sales/customers?new=customer`, `/purchases/vendors?new=vendor`, `/stock?new=product`, `/stock/equipment?new=equipment`, `/team?new=person`, `/team/payroll?new=payroll` |
