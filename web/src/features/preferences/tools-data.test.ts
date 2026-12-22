import { describe, expect, it } from 'vitest'
import { ALL_TOOLS, searchTools, TOOL_GROUPS, toolGroups } from './tools-data'

// The server pages Tools listed before the regrouping. None may get lost.
const OLD = (
  '/reports/spt-checklist /reports/tax-export /reports/tax-check /reports/self-test /sales-tax-chain /withholding ' +
  '/transactions/tax-details/bulk /tax-calendar /tax-profile /pph21-calculator /bpjs-calculator /reports/rekonsiliasi-fiskal ' +
  '/reports/tax-summary /reports/ppn-summary /reports/ppn-detail /reports/ppn-crosscheck /reports/pph23-withholding ' +
  '/reports/pph23-detail /evidence/missing /evidence/requirements /evidence/bank-statements /contracts /evidence/audit-pack ' +
  '/tax-audit /tax-audit/archive /journals /templates /drafts /tags/types /reports/fiscal-closing /fiscal-periods ' +
  '/statements/shareholder /decisions /analysis-reports /reports /reports/period /reports/project-profitability ' +
  '/reports/client-profitability /reports/client-ranking /reports/tag-summary /reports/depreciation /reports/aging/receivables ' +
  '/reports/aging/payables /alerts/config /alerts/history /assets/verification /assets/disposals /assets/categories ' +
  '/inventory/bom /inventory/production /inventory/reports /inventory/stock /products/categories /salary-components ' +
  '/payroll/reconciliation /self-service/bukti-potong /settings/mfa /account/password /settings/devices /settings/api-clients ' +
  '/bank-reconciliation/parser-configs /settings/import /settings/export /settings/telegram /settings/data-subjects ' +
  '/settings/audit-logs /users /settings/about'
).split(' ')

describe('Tools list', () => {
  it('has every old page exactly once, plus the tax audit cases', () => {
    expect(OLD.length).toBe(68)
    expect(ALL_TOOLS.map((t) => t.href).sort()).toEqual([...OLD, '/tax-audit/cases'].sort())
  })
  it('has ten groups and short lines', () => {
    expect(TOOL_GROUPS.length).toBe(10)
    for (const g of TOOL_GROUPS) expect(g.purpose.split(' ').length, g.title).toBeLessThanOrEqual(6)
    for (const t of [...ALL_TOOLS, ...TOOL_GROUPS.flatMap((g) => g.rows)]) expect(t.text.length, t.name).toBeLessThanOrEqual(60)
  })
  it('opens the first page of a family that the user may open', () => {
    const rows = (perm: string) => toolGroups((...any) => any.length === 0 || any.includes(perm)).flatMap((g) => g.rows)
    for (const g of toolGroups(() => true)) for (const r of g.rows) expect(r.href).toBe(r.pages[0].href)
    expect(rows('CALCULATOR_USE').find((r) => r.name === 'Calculators')?.href).toBe('/pph21-calculator')
    expect(rows('TAX_REPORT_VIEW').some((r) => r.name === 'Tax audit')).toBe(false)
    // No permission at all: only the tools for everybody.
    expect(rows('NONE').map((r) => r.href)).toEqual(['/settings/mfa', '/account/password'])
  })
  it.each([
    ['bpjs calculator', '/bpjs-calculator'],
    ['ppn cross-check', '/reports/ppn-crosscheck'],
    ['pph 23 bupot', '/reports/pph23-detail'],
    ['disposal', '/assets/disposals'],
    ['tax audit cases', '/tax-audit/cases'],
    ['umur hutang', '/reports/aging/payables'],
    ['alert history', '/alerts/history'],
  ])('search opens a family member: %s', (text, href) => expect(searchTools(() => true, text)[0]?.href).toBe(href))
  it('search finds every page by its own name and hides what the user cannot open', () => {
    for (const t of ALL_TOOLS) expect(searchTools(() => true, t.name).map((f) => f.href), t.name).toContain(t.href)
    expect(searchTools((...any) => any.length === 0, 'calculator')).toEqual([])
  })
})
