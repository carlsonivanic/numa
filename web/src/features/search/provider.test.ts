import { describe, expect, it } from 'vitest'
import { group, plain } from './provider'

describe('search', () => {
  it('opens each type at its native place and hides raw status words', () => {
    const groups = group(
      [
        { type: 'INVOICE', id: '1', title: 'A', subtitle: 'Client - PARTLY_PAID', url: null },
        { type: 'ASSET', id: '2', title: 'B', subtitle: null, url: '/assets/2' },
        { type: 'TEMPLATE', id: '3', title: 'C', subtitle: null, url: '/templates/3' },
      ],
      'zzz',
      () => true,
    )
    expect(groups.map((g) => [g.title, g.hits[0].to ?? g.hits[0].href])).toEqual([
      ['Invoices', '/sales?doc=invoice:1'],
      ['Equipment', '/stock/equipment?asset=2'],
      ['Entry templates', '/templates/3'],
    ])
    expect(groups[0].hits[0].subtitle).toBe('Client - Partly paid')
    expect(plain('PAID')).toBe('Paid')
  })
  it('adds tool pages that match the words', () => {
    expect(group([], 'audit log', () => true)[0].hits[0].href).toBe('/settings/audit-logs')
    expect(group([], 'audit log', (...p) => p.length === 0)).toEqual([])
  })
})
